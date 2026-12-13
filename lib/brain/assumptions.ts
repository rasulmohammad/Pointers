// Every number the prediction and nudge logic assumes lives in this one file.
// Guess: all values here are demo assumptions, not measured. The merchant console
// shows them as estimates (`is_estimate: true`). docs/DESIGN.md, "Recommendation and prediction logic".

import type { OfferType, TargetGroup } from "../contract";

/** A group smaller than this is never shown to a merchant. */
export const MIN_GROUP_SIZE = 5;

/** About a 10-minute walk. */
export const WALK_RADIUS_M = 800;

/** Guess: a nudge needs at least this much estimated value, in cents. */
export const NUDGE_MIN_VALUE_CENTS = 300;

/** Design default: 3 nudges a day for each member. We count the last 24 hours. */
export const MEMBER_NUDGE_LIMIT_24H = 3;

/** Guess: quiet hours, New York time. The design makes this a member setting. */
export const QUIET_START_MIN = 21 * 60;
export const QUIET_END_MIN = 9 * 60;

/** The same rule does not offer to the same member twice inside this many days. */
export const RULE_COOLDOWN_DAYS = 7;

/**
 * NUDGE_MODE env flag. Default "test".
 * - test: 1 nudge every 20 seconds. No quiet hours, cooldown or daily limit.
 * - demo: 3 nudges in 10 minutes. No quiet hours, cooldown or daily limit.
 * - live: the design rules. 3 nudges in 24 hours, quiet hours, cooldown and daily limit.
 */
export type NudgeMode = "test" | "demo" | "live";

export interface NudgeLimits {
  mode: NudgeMode;
  /** Most nudges for one member inside the window. */
  maxNudges: number;
  windowMs: number;
  quietHours: boolean;
  /** The rule cooldown and the rule daily limit. */
  ruleLimits: boolean;
}

const LIMITS: Record<NudgeMode, NudgeLimits> = {
  test: { mode: "test", maxNudges: 1, windowMs: 20_000, quietHours: false, ruleLimits: false },
  demo: { mode: "demo", maxNudges: 3, windowMs: 10 * 60_000, quietHours: false, ruleLimits: false },
  live: { mode: "live", maxNudges: MEMBER_NUDGE_LIMIT_24H, windowMs: 86_400_000, quietHours: true, ruleLimits: true },
};

export const LIVE_LIMITS = LIMITS.live;

export function nudgeLimits(env: Record<string, string | undefined>): NudgeLimits {
  const mode = env.NUDGE_MODE;
  return mode === "demo" || mode === "live" ? LIMITS[mode] : LIMITS.test;
}

/** A text reply of YES counts for the latest text offer inside this window. */
export const DIRECTIONS_WINDOW_MIN = 180;

/** A visit counts for an offer if the offer was sent inside this window. */
export const REDEEM_WINDOW_HOURS = 24;

/** Used when a merchant has no visits yet. */
export const FALLBACK_AVG_CHECK_CENTS = 2500;

/** Guess: dollar value of one Bilt point. A setting in the design. */
export const POINT_VALUE_CENTS = 1;

export interface GroupAssumption {
  /** Chance a member in the group visits in the next 7 days with the offer. */
  pOffer: number;
  /** Same chance with no offer. */
  pNoOffer: number;
  /** Chance a member who visits uses the offer. */
  pRedeem: number;
  offerType: OfferType;
  offerValue: string;
  /** Estimated cost to the merchant of one redemption, in cents. */
  offerCostCents: (avgCheckCents: number) => number;
}

export const GROUP_ASSUMPTIONS: Record<TargetGroup, GroupAssumption> = {
  lapsed_regular: {
    pOffer: 0.3,
    pNoOffer: 0.1,
    pRedeem: 0.3,
    offerType: "free_item",
    offerValue: "Free dessert",
    offerCostCents: () => 600,
  },
  new_neighbor: {
    pOffer: 0.35,
    pNoOffer: 0.15,
    pRedeem: 0.35,
    offerType: "discount",
    offerValue: "10",
    offerCostCents: (avg) => Math.round(avg * 0.1),
  },
  nearby_slow_hour: {
    pOffer: 0.2,
    pNoOffer: 0.08,
    pRedeem: 0.2,
    offerType: "bonus_points",
    offerValue: "500",
    offerCostCents: () => 500 * POINT_VALUE_CENTS,
  },
  near_milestone: {
    pOffer: 0.4,
    pNoOffer: 0.2,
    pRedeem: 0.4,
    offerType: "free_item",
    offerValue: "Free coffee",
    offerCostCents: () => 400,
  },
};

/** Which rule wins when two rules match one member. Higher first. */
export const GROUP_PRIORITY: Record<TargetGroup, number> = {
  lapsed_regular: 4,
  near_milestone: 3,
  new_neighbor: 2,
  nearby_slow_hour: 1,
};
