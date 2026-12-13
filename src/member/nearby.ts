// Pure logic that turns the position history into the ranked Nearby list.
// It uses the position timestamp as "now", so a replay gives the same list as the live walk.

import type { Card, PlaceWithRewards } from "../../lib/contract";
import { walkingDistance, walkingHeading } from "../lib/geo";
import { rankPlaces, type RankedPlace } from "../lib/ranking";
import type { PlaceCardData } from "../ui/components";
import type { GeoPoint } from "./location";
import type { LocationStatus } from "./useLiveLocation";

// How many places the list shows. Guess: more than 20 rows is too many while walking.
export const MAX_LIST_ROWS = 20;

// DESIGN.md: when GPS accuracy is worse than about 30 m, ask instead of guessing.
export const LOW_ACCURACY_METRES = 30;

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

export interface WhichPlaceChoice {
  id: string;
  name: string;
  distanceM: number;
}

/**
 * The 2 or 3 places to ask about when live GPS is not sure ("Are you at X or Y?").
 * Empty when accuracy is good, the position is not live GPS, or fewer than 2 open places are in reach.
 */
export function whichPlaceChoices(ranked: readonly RankedPlace[], here: GeoPoint | null): WhichPlaceChoice[] {
  if (!here || here.source !== "live" || here.accuracy <= LOW_ACCURACY_METRES) return [];
  const inReach = ranked
    .filter((r) => r.open !== false && r.distanceMetres <= here.accuracy)
    .sort((a, b) => a.distanceMetres - b.distanceMetres)
    .slice(0, 3);
  if (inReach.length < 2) return [];
  return inReach.map((r) => ({ id: r.place.id, name: r.place.name, distanceM: r.distanceMetres }));
}

/**
 * True when the map screen starts location by itself. The member already allowed location,
 * so a new sign-in shows the map and the rewards without the "Show rewards near me" tap.
 */
export function shouldAutoStart(i: { locationOptIn: boolean; status: LocationStatus }): boolean {
  return i.locationOptIn && i.status === "idle";
}

/**
 * Places this close to the top place are not drawn on the map: they would sit under the red pin.
 * Many places share one address, for example about 30 places in Chelsea Market. They stay in the list.
 */
const UNDER_PIN_METRES = 15;

/** The places to draw: all of them, except the ones under the red pin of the top place. */
export function placesToDraw<T extends { top: boolean; lat: number; lng: number }>(places: readonly T[]): readonly T[] {
  const top = places.find((p) => p.top);
  if (!top) return places;
  return places.filter((p) => p.top || walkingDistance(p, top) > UNDER_PIN_METRES);
}
