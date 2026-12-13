// Bilt points that a visit earns. The member app shows points, not dollars (Nikita, Dec 12).
// Card rewards, perks and offers are shown apart: Bilt does not pay them in points.

import { typicalSpendCents } from "../lib/ranking";

/**
 * Estimated Bilt points for one visit: typical spend in dollars times the Bilt points rate.
 * Null rate (not a partner) gives 0.
 */
export function estimateBiltPoints(cuisine: string | null, biltPointsRate: number | null): number {
  if (!biltPointsRate) return 0;
  return Math.round((typicalSpendCents(cuisine) / 100) * biltPointsRate);
}

/** 75 -> "75", 1200 -> "1,200". */
export function formatPoints(points: number): string {
  return Math.round(points).toLocaleString("en-US");
}
