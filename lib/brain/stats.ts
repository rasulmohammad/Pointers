import type { Visit } from "../contract";
import { FALLBACK_AVG_CHECK_CENTS } from "./assumptions";
import { DAY_MS, localParts } from "./time";

export interface MerchantStats {
  avgCheckCents: number;
  /** Local hours (0 to 23) with clearly fewer visits than the usual open hour. */
  slowHours: number[];
}

const WINDOW_DAYS = 90;
// Lunch to early evening. Guess: place hours are unknown, so we judge only the hours when nudges are allowed and most places are open.
const FIRST_HOUR = 11;
const LAST_HOUR = 20;
/** With fewer visits than this, we do not call any hour slow. */
const MIN_VISITS_FOR_SLOW = 20;

/** Stats from the visits at one merchant. Pass only visits for that merchant. */
export function merchantStats(visitsHere: Visit[], now: Date): MerchantStats {
  const since = now.getTime() - WINDOW_DAYS * DAY_MS;
  const recent = visitsHere.filter((v) => new Date(v.timestamp).getTime() >= since);
  const avg =
    recent.length > 0
      ? Math.round(recent.reduce((s, v) => s + v.amount_cents, 0) / recent.length)
      : FALLBACK_AVG_CHECK_CENTS;
  const slowHours: number[] = [];
  if (recent.length >= MIN_VISITS_FOR_SLOW) {
    const counts = new Array<number>(24).fill(0);
    for (const v of recent) {
      const h = localParts(new Date(v.timestamp)).hour;
      counts[h] = (counts[h] ?? 0) + 1;
    }
    let sum = 0;
    for (let h = FIRST_HOUR; h <= LAST_HOUR; h++) sum += counts[h] ?? 0;
    const mean = sum / (LAST_HOUR - FIRST_HOUR + 1);
    for (let h = FIRST_HOUR; h <= LAST_HOUR; h++) {
      if ((counts[h] ?? 0) < mean * 0.5) slowHours.push(h);
    }
  }
  return { avgCheckCents: avg > 0 ? avg : FALLBACK_AVG_CHECK_CENTS, slowHours };
}

/** [14,15,16,19] to ["2 PM to 5 PM", "7 PM to 8 PM"]. */
export function describeHours(hours: number[]): string[] {
  const out: string[] = [];
  const fmt = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h >= 12 && h < 24 ? "PM" : "AM"}`;
  let start: number | null = null;
  let prev: number | null = null;
  const flush = () => {
    if (start !== null && prev !== null) out.push(`${fmt(start)} to ${fmt(prev + 1)}`);
  };
  for (const h of [...hours].sort((a, b) => a - b)) {
    if (prev !== null && h === prev + 1) {
      prev = h;
    } else {
      flush();
      start = h;
      prev = h;
    }
  }
  flush();
  return out;
}
