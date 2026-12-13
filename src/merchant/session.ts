// Demo merchant sign-in, kept in this browser only. There is no real merchant account yet.

import { busyToTraffic, nyDayOfWeek, pickBusyPlace, type LiveBusyResponse } from "./busy-times";
import { busySnapshot } from "./busy-snapshot";
import { fakeMerchantData, type MerchantData } from "./data";

const KEY = "pointers.merchant.session";

export interface MerchantSession {
  merchantId: string;
  name: string;
  signedInAt: string;
}

/** The demo restaurant. The fake place name ends in "(fake)": the Simulated badge says so instead. */
export const DEMO_MERCHANT = {
  id: fakeMerchantData.merchant.id,
  name: fakeMerchantData.merchant.name.replace(/\s*\(fake\)$/, ""),
};

const savedAt = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

const nyTime = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** The restaurant the console shows: the first saved place with data for today. Null: the demo restaurant. */
export function busyPlaceId(day = nyDayOfWeek()): string | null {
  return busySnapshot.fetched_at ? (pickBusyPlace(busySnapshot, day)?.place.placeId ?? null) : null;
}

/**
 * The console's data. With a live String reply: that restaurant's busy times, read now.
 * Else with a busy-times snapshot: the saved busy times. Without either: the demo restaurant.
 * Sales, stock and members are always simulated.
 */
export function merchantData(day = nyDayOfWeek(), live: LiveBusyResponse | null = null): MerchantData & { detail: string } {
  const liveTraffic = live ? busyToTraffic(live.place, day) : null;
  if (live && liveTraffic) {
    const p = live.place;
    const parts = [
      `Read ${nyTime(live.fetched_at)}`,
      p.openStatus,
      p.rating != null ? `${p.rating} stars${p.reviewCount != null ? ` (${p.reviewCount.toLocaleString("en-US")} reviews)` : ""}` : null,
      p.liveBusyness ? `Google says ${p.liveBusyness.pct}% busy now` : "No live reading from Google this hour",
    ].filter(Boolean);
    return {
      ...fakeMerchantData,
      merchant: { id: DEMO_MERCHANT.id, name: p.name },
      traffic: liveTraffic,
      detail: p.address || "Chelsea",
      traffic_source: {
        label: "Busy times: Google Maps, live through String",
        detail: `${parts.join(" · ")}. Sales, stock and members are simulated.`,
        live: true,
      },
    };
  }
  const real = busySnapshot.fetched_at ? pickBusyPlace(busySnapshot, day) : null;
  if (!real) return { ...fakeMerchantData, merchant: DEMO_MERCHANT, detail: "Chelsea · demo restaurant" };
  const saved = real.place.liveBusyness;
  return {
    ...fakeMerchantData,
    merchant: { id: DEMO_MERCHANT.id, name: real.place.name },
    traffic: real.traffic,
    detail: real.place.address || "Chelsea",
    traffic_source: {
      label: "Busy times: Google Maps, read with String",
      detail:
        `Saved ${savedAt(busySnapshot.fetched_at!)}` +
        (saved ? ` · Google live reading then: ${saved.pct}% busy` : "") +
        ". Sales, stock and members are simulated.",
    },
  };
}

/** GET /api/busy-times for one place. Null when String or the server did not reply: the caller keeps the saved data. */
export async function fetchLiveBusy(placeId: string): Promise<LiveBusyResponse | null> {
  try {
    const res = await fetch(`/api/busy-times?placeId=${encodeURIComponent(placeId)}`);
    if (!res.ok) return null;
    const body = (await res.json()) as LiveBusyResponse;
    return body?.place?.placeId === placeId ? body : null;
  } catch {
    return null;
  }
}

export function loadMerchantSession(): MerchantSession | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<MerchantSession>;
    return typeof s.merchantId === "string" && typeof s.name === "string" ? (s as MerchantSession) : null;
  } catch {
    return null;
  }
}

export function saveMerchantSession(s: MerchantSession | null): void {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode: the session lasts until the page reloads.
  }
}

/** Signs in as the demo restaurant and returns the session. */
export function signInDemoMerchant(): MerchantSession {
  const m = merchantData().merchant;
  const s = { merchantId: m.id, name: m.name, signedInAt: new Date().toISOString() };
  saveMerchantSession(s);
  return s;
}
