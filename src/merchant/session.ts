// Demo merchant sign-in, kept in this browser only. There is no real merchant account yet.

import { pickBusyPlace, nyDayOfWeek } from "./busy-times";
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

/**
 * The console's data. With a busy-times snapshot: a real restaurant's name and Google busy times,
 * with simulated sales and stock. Without one: the demo restaurant.
 */
export function merchantData(day = nyDayOfWeek()): MerchantData & { detail: string } {
  const real = busySnapshot.fetched_at ? pickBusyPlace(busySnapshot, day) : null;
  if (!real) return { ...fakeMerchantData, merchant: DEMO_MERCHANT, detail: "Chelsea · demo restaurant" };
  const live = real.place.liveBusyness;
  return {
    ...fakeMerchantData,
    merchant: { id: DEMO_MERCHANT.id, name: real.place.name },
    traffic: real.traffic,
    detail: real.place.address || "Chelsea",
    traffic_source: {
      label: "Busy times: Google Maps, read with String",
      detail:
        `Saved ${savedAt(busySnapshot.fetched_at!)}` +
        (live ? ` · Google live reading then: ${live.pct}% busy` : "") +
        ". Sales, stock and members are simulated.",
    },
  };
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
