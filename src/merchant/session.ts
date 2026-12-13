// Demo merchant sign-in, kept in this browser only. There is no real merchant account yet.

import { fakeMerchantData } from "./data";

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
  const s = { merchantId: DEMO_MERCHANT.id, name: DEMO_MERCHANT.name, signedInAt: new Date().toISOString() };
  saveMerchantSession(s);
  return s;
}
