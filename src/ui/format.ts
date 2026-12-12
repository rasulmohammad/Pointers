// Display helpers. Money in the contract is in US cents.

/** 420 -> "$4.20", 400 -> "$4", 12000 -> "$120". */
export function formatUsd(cents: number): string {
  const dollars = cents / 100;
  if (Number.isInteger(dollars)) return `$${dollars.toLocaleString("en-US")}`;
  return `$${dollars.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Walking speed for time estimates, in meters per minute (about 4.8 km/h). */
export const WALK_M_PER_MIN = 80;

/** 160 -> "2 min walk". Below 1 minute -> "Here". */
export function formatWalk(meters: number): string {
  const minutes = Math.round(meters / WALK_M_PER_MIN);
  if (minutes < 1) return "Here";
  return `${minutes} min walk`;
}

/** 3 -> "3x". 1.5 -> "1.5x". */
export function formatRate(rate: number): string {
  return `${Number.isInteger(rate) ? rate : rate.toFixed(1)}x`;
}
