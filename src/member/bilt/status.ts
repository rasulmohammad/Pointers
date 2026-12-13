// Member status and taste profile from the member's synced Bilt data (GET /api/me).
// Reads the real tools (get_loyalty_user, get_latest_reservations) and the demo fixtures
// (get_points_balance, get_dining_reservations).

import type { PlaceWithRewards } from "../../../lib/contract";
import type { AccountView, ToolSnapshot } from "../../../lib/bilt/types";
import type { MemberProfile } from "../../lib/ranking";
import { namesMatch } from "./match";

export interface BiltStatus {
  tier: string | null;
  points: number | null;
  nextTier: string | null;
  /** Points still needed for the next tier. Null when unknown. */
  pointsToNextTier: number | null;
  simulated: boolean;
}

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (x && typeof x === "object" && !Array.isArray(x) ? (x as Obj) : {});
const num = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
const str = (x: unknown): string | null => (typeof x === "string" && x ? x : null);

function snapshot(view: AccountView, tools: string[]): ToolSnapshot | null {
  for (const section of view.sections) {
    for (const item of section.items) if (item.ok && tools.includes(item.tool)) return item;
  }
  return null;
}

/** Bilt tools wrap data in { success, data }. The fixtures do not. */
const inner = (data: unknown): Obj => {
  const o = obj(data);
  return "success" in o && "data" in o ? obj(o.data) : o;
};

/** Tier and points. Null when the sync has neither tool. */
export function biltStatus(view: AccountView | null): BiltStatus | null {
  if (!view) return null;
  const real = snapshot(view, ["get_loyalty_user"]);
  if (real) {
    const d = inner(real.data);
    const tierPoints = num(d.tierPoints);
    const threshold = num(d.nextTierPointThreshold);
    return {
      tier: str(d.currentTierName),
      points: num(d.availablePoints),
      nextTier: str(d.nextTierName),
      pointsToNextTier: tierPoints !== null && threshold !== null ? Math.max(0, threshold - tierPoints) : null,
      simulated: view.simulated,
    };
  }
  const fake = snapshot(view, ["get_points_balance"]);
  if (fake) {
    const d = inner(fake.data);
    const progress = obj(d.progress);
    const done = num(progress.points_this_year);
    const needed = num(progress.points_needed);
    return {
      tier: str(d.tier),
      points: num(d.points),
      nextTier: str(d.next_tier),
      pointsToNextTier: done !== null && needed !== null ? Math.max(0, needed - done) : null,
      simulated: view.simulated,
    };
  }
  return null;
}

/** Restaurant names from the member's reservations, past and upcoming. */
export function reservationNames(view: AccountView | null): string[] {
  if (!view) return [];
  const names: string[] = [];
  const real = snapshot(view, ["get_latest_reservations"]);
  if (real) {
    const list = inner(real.data).reservations;
    for (const r of Array.isArray(list) ? list : []) {
      const name = str(obj(obj(r).reservation_details).restaurant_name);
      if (name) names.push(name);
    }
  }
  const fake = snapshot(view, ["get_dining_reservations"]);
  if (fake) {
    const d = inner(fake.data);
    for (const key of ["upcoming", "past"]) {
      const list = d[key];
      for (const r of Array.isArray(list) ? list : []) {
        const name = str(obj(r).restaurant);
        if (name) names.push(name);
      }
    }
  }
  return names;
}

/**
 * Taste profile from the member's reservations: each booked restaurant that matches one of our places
 * adds to that place's cuisine. The most booked cuisine gets 1. Null when nothing matches.
 */
export function tasteFromReservations(names: readonly string[], places: readonly PlaceWithRewards[]): MemberProfile | null {
  const counts: Record<string, number> = {};
  for (const name of names) {
    const place = places.find((p) => p.cuisine && namesMatch(name, p.name));
    if (place?.cuisine) counts[place.cuisine] = (counts[place.cuisine] ?? 0) + 1;
  }
  const max = Math.max(0, ...Object.values(counts));
  if (max === 0) return null;
  const cuisineAffinity: Record<string, number> = {};
  for (const [cuisine, n] of Object.entries(counts)) cuisineAffinity[cuisine] = n / max;
  return { source: "bilt-mcp", cuisineAffinity };
}
