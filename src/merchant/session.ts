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

/**
 * The demo merchant: a real Bilt partner. The ID here is a placeholder.
 * The console takes the real ID from the text blast reply.
 */
export const DEMO_MERCHANT = {
  id: fakeMerchantData.merchant.id,
  name: "RH Champagne & Caviar Bar",
};
const DEMO_DETAIL = "RH Guesthouse, 55 Gansevoort St";

const savedAt = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/**
 * The console's data, always for the demo merchant. With a busy-times snapshot: the Google busy times
 * of the first saved restaurant, with simulated sales and stock. Without one: simulated busy times.
 */
export function merchantData(day = nyDayOfWeek()): MerchantData & { detail: string } {
  const real = busySnapshot.fetched_at ? pickBusyPlace(busySnapshot, day) : null;
  if (!real) return { ...fakeMerchantData, merchant: DEMO_MERCHANT, detail: DEMO_DETAIL };
  const live = real.place.liveBusyness;
  return {
    ...fakeMerchantData,
    merchant: DEMO_MERCHANT,
    traffic: real.traffic,
    detail: DEMO_DETAIL,
    traffic_source: {
      label: `Busy times: Google Maps for ${real.place.name}, read with String`,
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
