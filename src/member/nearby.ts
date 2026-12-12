// Pure logic that turns the position history into the ranked Nearby list.
// It uses the position timestamp as "now", so a replay gives the same list as the live walk.

import type { Card, PlaceWithRewards } from "../../lib/contract";
import { walkingHeading } from "../lib/geo";
import { rankPlaces, type RankedPlace } from "../lib/ranking";
import type { PlaceCardData } from "../ui/components";
import type { GeoPoint } from "./location";

// How many places the list shows. Guess: more than 20 rows is too many while walking.
export const MAX_LIST_ROWS = 20;

// The heading uses the last 3 positions.
export const HISTORY_LENGTH = 3;

export interface NearbyInput {
  history: readonly GeoPoint[];
  places: readonly PlaceWithRewards[];
  cards: readonly Card[];
  linkedCardIds: readonly string[];
  offerCentsByPlace?: Readonly<Record<string, number>>;
}

export interface NearbyResult {
  heading: number | null;
  ranked: RankedPlace[];
}

/** Adds a point and keeps only the last HISTORY_LENGTH points. */
export function pushHistory(history: readonly GeoPoint[], point: GeoPoint): GeoPoint[] {
  return [...history, point].slice(-HISTORY_LENGTH);
}

export function computeNearby({ history, places, cards, linkedCardIds, offerCentsByPlace }: NearbyInput): NearbyResult {
  const here = history[history.length - 1];
  if (!here) return { heading: null, ranked: [] };
  const heading = walkingHeading(history);
  const ranked = rankPlaces(places, {
    here,
    heading,
    cards,
    linkedCardIds,
    now: new Date(here.timestamp),
    offerCentsByPlace,
  });
  return { heading, ranked };
}

/** Open (or unknown hours) first, best rank first. Closed places only when showClosed is on, at the end. */
export function visibleRows(ranked: readonly RankedPlace[], showClosed: boolean): RankedPlace[] {
  const open = ranked.filter((r) => r.open !== false);
  const closed = showClosed ? ranked.filter((r) => r.open === false).sort((a, b) => a.distanceMetres - b.distanceMetres) : [];
  return [...open.slice(0, MAX_LIST_ROWS), ...closed.slice(0, MAX_LIST_ROWS)];
}

/** Maps a ranked place to the shape of Nikita's PlaceCard. */
export function toPlaceCardData(r: RankedPlace): PlaceCardData {
  const partner = r.place.partner;
  const cardRate = r.bestCard?.earn_rates.dining ?? null;
  return {
    id: r.place.id,
    name: r.place.name,
    cuisine: r.place.cuisine,
    openNow: r.open,
    distanceM: r.distanceMetres,
    valueCents: Math.round(r.valueCents),
    biltPointsRate: partner ? partner.bilt_points_rate : null,
    perk: partner?.perk ?? null,
    bestCard: r.bestCard && cardRate ? { name: r.bestCard.name, rate: cardRate } : null,
    offer: null,
    // Only partner rewards need Bilt to confirm them. Card rewards come from public card pages.
    confirmed: partner ? partner.confirmed : true,
    simulated: r.place.source === "fake",
  };
}
