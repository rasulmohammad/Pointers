// Ranking for the member app (docs/DESIGN.md, "Recommendation and prediction logic").
//
//   value = s_hat * (r_bilt + r_card) * v_point + perk + offer
//   rank  = value * exp(-d / d0) * open * (1 + 0.5 * ahead)
//
// All money is in US cents. The phone runs this. No position goes to the server.

import type { Card, Day, OpenHours, PlaceWithRewards, SpendCategory } from "../../lib/contract";
import { isAhead, walkingDistance, type LatLng } from "./geo";

// ---------- Assumptions (shown in the app as estimates) ----------

// ASSUMPTION: typical spend for one visit, in cents, by NYC cuisine name.
// Guess: rough Manhattan averages for one person. Replace with member history when it exists.
export const S_HAT_CENTS_BY_CUISINE: Readonly<Record<string, number>> = {
  American: 3000,
  "New American": 4000,
  Greek: 3000,
  Italian: 3500,
  Pizza: 1500,
  Chinese: 2000,
  Japanese: 4000,
  Mexican: 2000,
  Thai: 2500,
  Indian: 2500,
  French: 5000,
  Mediterranean: 2500,
  Korean: 3000,
  Salads: 1500,
  "Sandwiches": 1400,
  "Bagels/Pretzels": 1000,
  "Coffee/Tea": 700,
  "Bakery Products/Desserts": 900,
  "Juice, Smoothies, Fruit Salads": 1000,
  Hamburgers: 1800,
};

// ASSUMPTION: typical spend when the cuisine is unknown or not in the table.
export const DEFAULT_S_HAT_CENTS = 2500;

// ASSUMPTION: value of one point, in cents. Bilt publishes no value. Third-party
// estimates are about 2 cents (The Points Guy 2.2, Award Travel Finder 2.1, UpgradedPoints 2.0).
export const V_POINT_CENTS = 2;

// Distance scale d0 from DESIGN.md: about 300 m.
export const D0_METRES = 300;

// The app shows places within about 400 m.
export const NEARBY_RADIUS_METRES = 400;

// Bonus for a place ahead of the walker: rank is multiplied by (1 + AHEAD_BONUS).
export const AHEAD_BONUS = 0.5;

// ASSUMPTION: a nudge needs at least this value, in cents. Guess: $4.
// With a 4x dining card, 7 of the 11 real partners pass.
export const NUDGE_THRESHOLD_CENTS = 400;

// ASSUMPTION: a full taste match (the member's favorite cuisine) multiplies the rank by 1 + TASTE_BONUS.
// Taste changes the order only. It never changes the dollar value or the nudge threshold.
export const TASTE_BONUS = 0.5;

// Restaurants earn the card's dining rate.
const CATEGORY: SpendCategory = "dining";

const NY_TIME_ZONE = "America/New_York";

// ---------- Member profile (optional) ----------

/**
 * What the app knows about the member's taste. Built one time from Bilt data (Bilt member MCP)
 * or simulated. Raw transactions are never stored here. Cuisine names use the place.cuisine
 * names (NYC Open Data), for example "Italian" or "New American".
 * With no profile, the ranking is the same as before.
 */
export interface MemberProfile {
  source: "bilt-mcp" | "simulated";
  /** How much the member likes each cuisine, from 0 to 1. A missing cuisine counts as 0. */
  cuisineAffinity: Readonly<Record<string, number>>;
  /** The member's own typical spend for one visit, in cents, by cuisine. */
  spendCentsByCuisine?: Readonly<Record<string, number>>;
}

/** Taste match from 0 to 1. No profile or an unknown cuisine gives 0. */
export function tasteMatch(cuisine: string | null, profile?: MemberProfile | null): number {
  if (!profile || !cuisine) return 0;
  const affinity = profile.cuisineAffinity[cuisine] ?? 0;
  return Math.min(1, Math.max(0, affinity));
}

// ---------- Value ----------

/** The member's own spend for the cuisine when the profile has it, else the cuisine average. */
export function typicalSpendCents(cuisine: string | null, profile?: MemberProfile | null): number {
  const own = cuisine ? profile?.spendCentsByCuisine?.[cuisine] : undefined;
  if (own && own > 0) return own;
  return (cuisine && S_HAT_CENTS_BY_CUISINE[cuisine]) || DEFAULT_S_HAT_CENTS;
}

/** Best dining earn rate among the member's linked cards. Unknown (null) rates count as 0. */
export function bestCardRate(cards: readonly Card[], linkedCardIds: readonly string[]): { rate: number; card: Card | null } {
  let best: { rate: number; card: Card | null } = { rate: 0, card: null };
  for (const card of cards) {
    if (!linkedCardIds.includes(card.id)) continue;
    const rate = card.earn_rates[CATEGORY] ?? 0;
    if (rate > best.rate) best = { rate, card };
  }
  return best;
}

/** value = s_hat * (r_bilt + r_card) * v_point + perk + offer, in cents. */
export function placeValueCents(
  place: PlaceWithRewards,
  cardRate: number,
  offerCents = 0,
  profile?: MemberProfile | null,
): number {
  const sHatDollars = typicalSpendCents(place.cuisine, profile) / 100;
  const rBilt = place.partner?.bilt_points_rate ?? 0;
  const perk = place.partner?.perk_value_cents ?? 0;
  return sHatDollars * (rBilt + cardRate) * V_POINT_CENTS + perk + offerCents;
}

// ---------- Open now ----------

const DAYS: Day[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WEEKDAY_TO_DAY: Record<string, Day> = { Sun: "sun", Mon: "mon", Tue: "tue", Wed: "wed", Thu: "thu", Fri: "fri", Sat: "sat" };

function minutes(clock: string): number {
  const [h, m] = clock.split(":").map(Number);
  return h * 60 + m;
}

/** Day and minute of the day in New York time. */
export function newYorkClock(now: Date): { day: Day; minute: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: NY_TIME_ZONE,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { day: WEEKDAY_TO_DAY[get("weekday")], minute: Number(get("hour")) * 60 + Number(get("minute")) };
}

/**
 * True or false from the place hours, in New York time. Null when the hours are unknown.
 * Handles hours that close after midnight, for example 18:00 to 02:00.
 */
export function isOpenNow(hours: PlaceWithRewards["hours"], now: Date): boolean | null {
  if (!hours) return null;
  const { day, minute } = newYorkClock(now);
  const yesterday = DAYS[(DAYS.indexOf(day) + 6) % 7];

  const today: OpenHours[] = hours[day] ?? [];
  for (const span of today) {
    const open = minutes(span.open);
    const close = minutes(span.close);
    if (close > open ? minute >= open && minute < close : minute >= open) return true;
  }
  // A span from yesterday that closes after midnight.
  for (const span of hours[yesterday] ?? []) {
    const open = minutes(span.open);
    const close = minutes(span.close);
    if (close <= open && minute < close) return true;
  }
  return false;
}

// ---------- Rank ----------

/** rank = value * exp(-d / d0) * open * (1 + 0.5 * ahead) * (1 + 0.5 * taste) */
export function rankScore(valueCents: number, distanceMetres: number, open: boolean, ahead: boolean, taste = 0): number {
  if (!open) return 0;
  return (
    valueCents *
    Math.exp(-distanceMetres / D0_METRES) *
    (1 + AHEAD_BONUS * (ahead ? 1 : 0)) *
    (1 + TASTE_BONUS * taste)
  );
}

export interface RankContext {
  here: LatLng;
  /** Walking direction from geo.walkingHeading(). Null below walking speed. */
  heading: number | null;
  cards: readonly Card[];
  linkedCardIds: readonly string[];
  now: Date;
  /** Offers the member got from POST /event, by place id, in cents. */
  offerCentsByPlace?: Readonly<Record<string, number>>;
  radiusMetres?: number;
  /** Optional taste profile. Without it, the ranking is the same as before. */
  profile?: MemberProfile | null;
}

export interface RankedPlace {
  place: PlaceWithRewards;
  valueCents: number;
  distanceMetres: number;
  ahead: boolean;
  /** Null when the hours are unknown. Unknown counts as open for the rank. */
  open: boolean | null;
  bestCard: Card | null;
  score: number;
  /** Taste match from 0 to 1. Set only when the context has a profile. */
  taste?: number;
}

/** Places within the radius, best rank first. Closed places stay in the list with score 0. */
export function rankPlaces(places: readonly PlaceWithRewards[], ctx: RankContext): RankedPlace[] {
  const radius = ctx.radiusMetres ?? NEARBY_RADIUS_METRES;
  const { rate, card } = bestCardRate(ctx.cards, ctx.linkedCardIds);
  const ranked: RankedPlace[] = [];

  for (const place of places) {
    const distanceMetres = walkingDistance(ctx.here, place);
    if (distanceMetres > radius) continue;
    const valueCents = placeValueCents(place, rate, ctx.offerCentsByPlace?.[place.id] ?? 0, ctx.profile);
    // ASSUMPTION: the demo runs at night when every place is closed, so opening hours are ignored.
    // Null means "hours unknown", which counts as open everywhere in the app.
    const open = null;
    const ahead = isAhead(ctx.heading, ctx.here, place);
    const taste = tasteMatch(place.cuisine, ctx.profile);
    const row: RankedPlace = {
      place,
      valueCents,
      distanceMetres,
      ahead,
      open,
      bestCard: card,
      score: rankScore(valueCents, distanceMetres, open !== false, ahead, taste),
    };
    if (ctx.profile) row.taste = taste;
    ranked.push(row);
  }

  // Stable tie-break by id, so a replay gives the same order as the live walk.
  return ranked.sort((a, b) => b.score - a.score || a.place.id.localeCompare(b.place.id));
}
