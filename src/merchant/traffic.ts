// Hourly traffic forecast for the Today screen.
// Not in lib/contract.ts yet. See "File requests" in plans/ui-foundations.md.

import type { OpenHours } from "../../lib/contract";

export interface HourTraffic {
  /** Hour of the day, 0 to 23, New York time. */
  hour: number;
  /** Forecast number of visits in this hour. A group total, never a person. */
  expected_visits: number;
}

/**
 * An hour is slow when its forecast is below this share of the busiest hour.
 * 0.6, not 0.5: real Google busy times rarely fall below half of the peak while a restaurant is open.
 */
export const SLOW_SHARE = 0.6;

export function slowHours(traffic: HourTraffic[]): Set<number> {
  const peak = Math.max(0, ...traffic.map((t) => t.expected_visits));
  if (peak === 0) return new Set();
  return new Set(traffic.filter((t) => t.expected_visits < peak * SLOW_SHARE).map((t) => t.hour));
}

const clock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/**
 * The longest run of slow hours, as rule hours. Ties go to the earliest run.
 * Null when no hour is slow.
 */
export function longestSlowWindow(traffic: HourTraffic[]): OpenHours | null {
  const slow = slowHours(traffic);
  const hours = [...traffic].sort((a, b) => a.hour - b.hour).map((t) => t.hour);
  let bestStart = -1;
  let bestEnd = -1;
  let start: number | null = null;
  for (let i = 0; i < hours.length; i++) {
    const hour = hours[i];
    if (!slow.has(hour)) {
      start = null;
      continue;
    }
    if (start === null || hours[i - 1] !== hour - 1) start = hour;
    const end = hour + 1;
    if (end - start > bestEnd - bestStart) {
      bestStart = start;
      bestEnd = end;
    }
  }
  if (bestStart < 0) return null;
  const [s, e] = [bestStart, bestEnd];
  // A rule must close after it opens on the same day, so 24 becomes 23:59.
  return { open: clock(s), close: e >= 24 ? "23:59" : clock(e) };
}
