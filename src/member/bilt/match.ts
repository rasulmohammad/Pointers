// Matches Bilt restaurant results (Bilt member MCP: omnisearch, get_restaurant_by_name) to our places,
// and puts Bilt's real partner rates on them.
//
// Bilt results have no lat and lng, and their names and addresses differ from NYC Open Data:
//   Bilt "Cappone's", "11 Abingdon Sq"   ->  ours "CAPPONE'S SALUMERIA", "11 ABINGDON SQUARE"
//   Bilt "St Tropez", "304 W 4th St"      ->  ours "ST. TROPEZ", "302 WEST 4 STREET"
// So a match uses the name and the street together.

import type { Partner, PlaceWithRewards } from "../../../lib/contract";

/** One Bilt restaurant, in the app's shape. Built from one MCP merchant result. */
export interface BiltVenue {
  catalogId: string;
  name: string;
  /** Street line, for example "304 W 4th St". */
  street: string | null;
  /** Miles from the search point, when the search had a lat and lng. */
  distanceMiles: number | null;
  isPartner: boolean;
  /** Bilt points per dollar from the first "EARN_POINTS" offer, for example 3 for "3X". Null when none. */
  pointsRate: number | null;
  /** How the member can book: "in_app" can use make_reservation. */
  bookingHow: "in_app" | "external" | "no_times" | "not_offered" | null;
}

// ---------- Parse one MCP merchant ----------

interface McpOffer {
  value?: string | null;
  value_type?: string | null;
}

interface McpMerchant {
  merchant_catalog_id?: string;
  name?: string | null;
  address?: { street?: string | null } | null;
  distance_miles?: number | null;
  is_dining_partner?: boolean | null;
  offers?: McpOffer[] | null;
  booking?: { how?: string | null } | null;
}

/** "3X" -> 3, "1.5x" -> 1.5. Other offer values ("70%") give null. */
export function parsePointsRate(value: string | null | undefined): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*x\s*$/i.exec(value ?? "");
  return m ? Number(m[1]) : null;
}

const BOOKING_HOW = new Set(["in_app", "external", "no_times", "not_offered"]);

/** Turns one MCP merchant into a BiltVenue. Null when it has no id or name. */
export function toBiltVenue(m: McpMerchant): BiltVenue | null {
  if (!m.merchant_catalog_id || !m.name) return null;
  const rate = (m.offers ?? [])
    .filter((o) => !o.value_type || o.value_type === "EARN_POINTS")
    .map((o) => parsePointsRate(o.value))
    .find((r): r is number => r !== null);
  const how = m.booking?.how ?? null;
  return {
    catalogId: m.merchant_catalog_id,
    name: m.name,
    street: m.address?.street ?? null,
    distanceMiles: typeof m.distance_miles === "number" ? m.distance_miles : null,
    // get_restaurant_by_name sends is_dining_partner. Omnisearch does not: a points rate means a partner.
    isPartner: typeof m.is_dining_partner === "boolean" ? m.is_dining_partner : rate !== undefined,
    pointsRate: rate ?? null,
    bookingHow: how && BOOKING_HOW.has(how) ? (how as BiltVenue["bookingHow"]) : null,
  };
}

// ---------- Normalize names and streets ----------

// Words that say nothing about which restaurant it is.
const NAME_NOISE = new Set(["the", "nyc", "ny", "new", "york", "restaurant", "and", "at", "of"]);

/** "CAPPONE'S SALUMERIA" -> ["cappones", "salumeria"]. "St. Tropez" -> ["st", "tropez"]. */
export function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’.]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !NAME_NOISE.has(t));
}

/** True when all tokens of the shorter name are in the longer name. */
export function namesMatch(a: string, b: string): boolean {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (!ta.length || !tb.length) return false;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const longSet = new Set(long);
  return short.every((t) => longSet.has(t));
}

const STREET_WORDS: Record<string, string> = {
  st: "street",
  str: "street",
  ave: "avenue",
  av: "avenue",
  sq: "square",
  pl: "place",
  rd: "road",
  blvd: "boulevard",
  w: "west",
  e: "east",
  n: "north",
  s: "south",
};

export interface StreetParts {
  number: number | null;
  /** Normalized street name, for example "west 4 street". */
  name: string;
}

/** "304 W 4th St" and "302 WEST 4 STREET" both give the name "west 4 street". */
export function parseStreet(street: string | null | undefined): StreetParts | null {
  if (!street) return null;
  const words = street
    .toLowerCase()
    .replace(/[.,#]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return null;
  let number: number | null = null;
  if (/^\d+[a-z]?$/.test(words[0]) && words.length > 1) {
    number = parseInt(words[0], 10);
    words.shift();
  }
  const name = words
    .map((w) => w.replace(/^(\d+)(st|nd|rd|th)$/, "$1"))
    .map((w) => STREET_WORDS[w] ?? w)
    .join(" ");
  return { number, name };
}

/** Our place address is "302 WEST 4 STREET, New York, NY 10014". Takes the part before the first comma. */
function placeStreet(address: string): string {
  return address.split(",")[0] ?? address;
}

// Street numbers on the same block can differ a little between sources ("302" and "304").
const SAME_BLOCK_NUMBERS = 10;

const METRES_PER_MILE = 1609.344;
// A Bilt distance and our distance from the same point must agree within this, when both exist.
const DISTANCE_TOLERANCE_METRES = 250;

// ---------- Match ----------

export interface MatchOptions {
  /** Our distance from the search point to each place, by place id, in metres. */
  distanceMetresByPlace?: Readonly<Record<string, number>>;
}

/** Score for one Bilt venue and one place. 0 means no match. Higher is better. */
export function matchScore(venue: BiltVenue, place: PlaceWithRewards, opts: MatchOptions = {}): number {
  const ours = parseStreet(placeStreet(place.address));
  const theirs = parseStreet(venue.street);
  const sameStreet = !!ours && !!theirs && ours.name === theirs.name;
  const exactNumber = sameStreet && ours!.number !== null && ours!.number === theirs!.number;
  const nearNumber =
    sameStreet && ours!.number !== null && theirs!.number !== null && Math.abs(ours!.number - theirs!.number) <= SAME_BLOCK_NUMBERS;
  const nameOk = namesMatch(venue.name, place.name);

  // A distance that disagrees rules out the match (for example another branch of the same chain).
  const ourDistance = opts.distanceMetresByPlace?.[place.id];
  const distanceKnown = venue.distanceMiles !== null && ourDistance !== undefined;
  if (distanceKnown && Math.abs(venue.distanceMiles! * METRES_PER_MILE - ourDistance!) > DISTANCE_TOLERANCE_METRES) return 0;

  if (nameOk && exactNumber) return 4;
  if (nameOk && nearNumber) return 3;
  if (exactNumber) return 2; // Same address, different name: for example a hotel restaurant.
  // Same name, other street: a building with two entrances (Chelsea Market). The distance must agree.
  if (nameOk && distanceKnown) return 2;
  // Same name, no distance to check. Weak, so a street match wins over it.
  if (nameOk) return 1;
  return 0;
}

/**
 * Matches each Bilt venue to at most one place, and each place to at most one venue.
 * Returns venue by place id.
 */
export function matchVenues(
  venues: readonly BiltVenue[],
  places: readonly PlaceWithRewards[],
  opts: MatchOptions = {},
): Map<string, BiltVenue> {
  const pairs: { score: number; venue: BiltVenue; place: PlaceWithRewards }[] = [];
  for (const venue of venues) {
    for (const place of places) {
      const score = matchScore(venue, place, opts);
      if (score > 0) pairs.push({ score, venue, place });
    }
  }
  // Best pairs first. Stable tie-break, so the same input gives the same result.
  pairs.sort((a, b) => b.score - a.score || a.place.id.localeCompare(b.place.id) || a.venue.catalogId.localeCompare(b.venue.catalogId));

  const byPlace = new Map<string, BiltVenue>();
  const usedVenues = new Set<string>();
  for (const { venue, place } of pairs) {
    if (byPlace.has(place.id) || usedVenues.has(venue.catalogId)) continue;
    byPlace.set(place.id, venue);
    usedVenues.add(venue.catalogId);
  }
  return byPlace;
}

// ---------- Apply Bilt rates ----------

/**
 * Puts Bilt's partner data on the matched places:
 * - Bilt partner with a rate: the Bilt rate replaces our rate, and the rate is confirmed.
 * - Bilt says "not a partner": the place has no Bilt points.
 * - No match: the place keeps our file data.
 * Perks stay from our file. Bilt gives no perk value.
 */
export function applyBiltRates(
  places: readonly PlaceWithRewards[],
  venueByPlace: ReadonlyMap<string, BiltVenue>,
): PlaceWithRewards[] {
  return places.map((place) => {
    const venue = venueByPlace.get(place.id);
    if (!venue) return place;
    if (!venue.isPartner || venue.pointsRate === null) {
      return place.partner ? { ...place, partner: null } : place;
    }
    const partner: Partner = {
      place_id: place.id,
      bilt_points_rate: venue.pointsRate,
      perk: place.partner?.perk ?? null,
      perk_value_cents: place.partner?.perk_value_cents ?? 0,
      accepts_bilt_cash: place.partner?.accepts_bilt_cash ?? false,
      confirmed: true,
      source_url: null,
    };
    return { ...place, partner };
  });
}

// Bilt search results are near the search point. Places farther than this cannot match.
const MATCH_RADIUS_METRES = 1200;

/**
 * Matches one Bilt search to our places and returns the places with Bilt rates.
 * Run it when a new Bilt search arrives, not on each GPS update.
 * `distanceTo` gives metres from the search point to a place (geo.walkingDistance).
 */
export function withBiltRates(
  places: readonly PlaceWithRewards[],
  venues: readonly BiltVenue[],
  distanceTo: (place: PlaceWithRewards) => number,
): { places: PlaceWithRewards[]; venueByPlace: Map<string, BiltVenue> } {
  if (!venues.length) return { places: [...places], venueByPlace: new Map() };
  const distanceMetresByPlace: Record<string, number> = {};
  const near: PlaceWithRewards[] = [];
  for (const place of places) {
    const d = distanceTo(place);
    if (d <= MATCH_RADIUS_METRES) {
      distanceMetresByPlace[place.id] = d;
      near.push(place);
    }
  }
  const venueByPlace = matchVenues(venues, near, { distanceMetresByPlace });
  return { places: applyBiltRates(places, venueByPlace), venueByPlace };
}
