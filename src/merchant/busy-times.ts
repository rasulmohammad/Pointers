// Real busy times from Google Maps, read with String's Google Maps add-on (scripts/string-busy-times.ts).
// Google gives a 0-100 busyness for each hour, against the place's own busiest hour. Not a count of people.
// Place data only: no member data is here.

import type { HourTraffic } from "./traffic";

/** One hour of Google's "Popular times", as String returns it. */
export interface BusyHour {
  /** 0-23. 24 and up means after midnight. */
  hour: number;
  /** 0-100 against the busiest hour of the week. */
  typicalPct: number;
}

export interface BusyDay {
  /** 1 = Monday, 7 = Sunday. */
  dayOfWeek: number;
  hours: BusyHour[];
}

/** One restaurant in the snapshot. */
export interface BusyPlace {
  placeId: string;
  name: string;
  address: string;
  popularTimes: BusyDay[];
  /** Google's reading for the hour the snapshot was taken. Null when Google had none. */
  liveBusyness: { pct: number; text: string; day: string; hour: number } | null;
  /** Google's open line, for example "Open · Closes 10 PM". Live reads only. */
  openStatus?: string | null;
  rating?: number | null;
  reviewCount?: number | null;
}

/** GET /api/busy-times reply: one place, read from Google Maps through String at fetched_at. */
export interface LiveBusyResponse {
  fetched_at: string;
  source: string;
  place: BusyPlace;
}

type Json = Record<string, unknown>;

/** The rows in a String reply. String puts one row for each item in the first array of objects. */
export function stringRows(value: unknown, depth = 0): Json[] {
  if (Array.isArray(value)) {
    if (value.every((v) => v && typeof v === "object" && !Array.isArray(v))) return value as Json[];
    return [];
  }
  if (value && typeof value === "object" && depth < 4) {
    for (const v of Object.values(value)) {
      const found = stringRows(v, depth + 1);
      if (found.length > 0 && found.some((r) => "placeId" in r || "name" in r)) return found;
    }
  }
  return [];
}

/** One String Google Maps "place" row as a BusyPlace. Null when the row has no place ID or name. */
export function toBusyPlace(row: Json): BusyPlace | null {
  if (typeof row.placeId !== "string" || typeof row.name !== "string") return null;
  const popular = Array.isArray(row.popularTimes) ? (row.popularTimes as Json[]) : [];
  const days: BusyDay[] = popular
    .map((d) => ({
      dayOfWeek: Number(d.dayOfWeek),
      hours: (Array.isArray(d.hours) ? (d.hours as Json[]) : []).map((h) => ({
        hour: Number(h.hour),
        typicalPct: Number(h.typicalPct ?? 0),
      })),
    }))
    .filter((d) => d.dayOfWeek >= 1 && d.dayOfWeek <= 7);
  const live = row.liveBusyness as Json | null | undefined;
  return {
    placeId: row.placeId,
    name: row.name,
    address: typeof row.address === "string" ? row.address : "",
    popularTimes: days,
    liveBusyness:
      live && typeof live.pct === "number"
        ? { pct: live.pct, text: String(live.text ?? ""), day: String(live.day ?? ""), hour: Number(live.hour) }
        : null,
    openStatus: typeof row.openStatus === "string" ? row.openStatus : null,
    rating: typeof row.rating === "number" ? row.rating : null,
    reviewCount: typeof row.reviewCount === "number" ? row.reviewCount : null,
  };
}

export interface BusySnapshot {
  /** ISO time the snapshot was taken. Null: no snapshot yet. */
  fetched_at: string | null;
  source: string;
  places: BusyPlace[];
  /** Did a plain fetch of the same Google Maps page show busy times? Proof for the String track. */
  plain_fetch_found_busy_times: boolean | null;
}

/** Visits in a place's busiest hour. An estimate for a 40-seat restaurant: it turns Google's 0-100 into visits. */
export const PEAK_VISITS = 46;

/** Today in New York, 1 = Monday to 7 = Sunday. */
export function nyDayOfWeek(date = new Date()): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" }).format(date);
  return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(name) + 1;
}

/**
 * The usual visits by hour for one day, from Google's busy times.
 * Keeps the open hours only (busyness above 0), from the first to the last open hour.
 * Null when Google has too little data for that day, so the caller can fall back.
 */
export function busyToTraffic(place: BusyPlace, dayOfWeek: number, peakVisits = PEAK_VISITS): HourTraffic[] | null {
  const day = place.popularTimes.find((d) => d.dayOfWeek === dayOfWeek);
  if (!day) return null;
  const hours = day.hours
    .filter((h) => Number.isInteger(h.hour) && h.hour >= 0 && h.hour <= 23)
    .sort((a, b) => a.hour - b.hour);
  const open = hours.filter((h) => h.typicalPct > 0);
  if (open.length < 3) return null;
  const first = open[0].hour;
  const last = open[open.length - 1].hour;
  const byHour = new Map(hours.map((h) => [h.hour, h.typicalPct]));
  const out: HourTraffic[] = [];
  for (let hour = first; hour <= last; hour++) {
    const pct = Math.max(0, Math.min(100, byHour.get(hour) ?? 0));
    out.push({ hour, expected_visits: Math.round((pct / 100) * peakVisits) });
  }
  return out;
}

/** The first place in the snapshot with enough data for this day, with its traffic. */
export function pickBusyPlace(snapshot: BusySnapshot, dayOfWeek: number): { place: BusyPlace; traffic: HourTraffic[] } | null {
  for (const place of snapshot.places) {
    const traffic = busyToTraffic(place, dayOfWeek);
    if (traffic) return { place, traffic };
  }
  return null;
}
