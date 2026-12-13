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
