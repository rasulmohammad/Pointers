import { describe, expect, it } from "vitest";
import type { PlaceWithRewards } from "../../../lib/contract";
import {
  applyBiltRates,
  matchScore,
  matchVenues,
  namesMatch,
  parsePointsRate,
  parseStreet,
  toBiltVenue,
  withBiltRates,
  type BiltVenue,
} from "./match";

// Our 11 partner places (NYC Open Data names and addresses), each with the 4x rate from our file.
function place(id: string, name: string, address: string): PlaceWithRewards {
  return {
    id,
    name,
    address: `${address}, New York, NY 10014`,
    lat: 40.737,
    lng: -74.005,
    cuisine: "Italian",
    hours: null,
    health_grade: "A",
    source: "nyc-open-data",
    partner: {
      place_id: id,
      bilt_points_rate: 4,
      perk: null,
      perk_value_cents: 0,
      accepts_bilt_cash: false,
      confirmed: true,
      source_url: null,
    },
    specials: [],
  };
}

const ours = [
  place("st-tropez", "ST. TROPEZ", "302 WEST 4 STREET"),
  place("cappones", "CAPPONE'S SALUMERIA", "11 ABINGDON SQUARE"),
  place("stafili", "STAFILI WINE CAFE", "796 GREENWICH STREET"),
  place("la-devozione", "LA DEVOZIONE", "75 9 AVENUE"),
  place("serafina", "SERAFINA", "7 9 AVENUE"),
  place("le-b", "LE B NYC", "283 WEST 12 STREET"),
  place("dnd", "DO NOT DISTURB", "285 WEST 12 STREET"),
  place("dante", "DANTE APERITIVO", "51 BANK STREET"),
  place("marys", "MARY'S FISH CAMP", "626 HUDSON STREET"),
  place("cleo", "CLEO", "621 HUDSON STREET"),
  place("rh", "THE DINING ROOM / THE CHAMPAGNE & CAVIAR BAR AT RH GUESTHOUSE", "55 GANSEVOORT STREET"),
  // Not a partner, but close to Le B and Dante by name or address.
  place("le-bain", "LE BAIN / BOOM / THE ROOFTOP", "848 WASHINGTON STREET"),
  place("dante-wv", "DANTE WEST VILLAGE", "551 HUDSON STREET"),
];

function venue(catalogId: string, name: string, street: string | null, isPartner: boolean, pointsRate: number | null): BiltVenue {
  return { catalogId, name, street, distanceMiles: null, isPartner, pointsRate, bookingHow: "external" };
}

// What Bilt answered in step 1b (Sat Dec 12, 10 p.m.).
const bilt = [
  venue("b-st-tropez", "St Tropez", "304 W 4th St", true, 3),
  venue("b-cappones", "Cappone's", "11 Abingdon Sq", true, 3),
  venue("b-stafili-tribeca", "Stafili Wine Cafe", "222 W Broadway", true, 3),
  venue("b-stafili", "Stafili Wine Cafe", "796 Greenwich St", true, 3),
  venue("b-la-devozione", "La Devozione", "428 W 16th St", true, 3),
  venue("b-serafina", "Serafina Meatpacking", "7 9th Ave", true, 1),
  venue("b-le-b", "Le B.", "283 W 12th St", false, null),
  venue("b-dnd", "Do Not Disturb", "285 W 12th St", false, null),
  venue("b-dante", "Dante Aperitivo", "51 Bank St", false, null),
  venue("b-marys", "Mary's Fish Camp", "626 Hudson Street", false, null),
  venue("b-cleo", "Cleo", "621 Hudson St", false, null),
  venue("b-rh", "RH Guesthouse", "55 Gansevoort St", false, null),
];

describe("parse", () => {
  it("reads points rates", () => {
    expect(parsePointsRate("3X")).toBe(3);
    expect(parsePointsRate("1x")).toBe(1);
    expect(parsePointsRate("1.5X")).toBe(1.5);
    expect(parsePointsRate("70%")).toBeNull();
    expect(parsePointsRate(null)).toBeNull();
  });

  it("normalizes streets from both sources to the same name", () => {
    expect(parseStreet("304 W 4th St")).toEqual({ number: 304, name: "west 4 street" });
    expect(parseStreet("302 WEST 4 STREET")).toEqual({ number: 302, name: "west 4 street" });
    expect(parseStreet("7 9th Ave")?.name).toBe(parseStreet("7 9 AVENUE")?.name);
    expect(parseStreet("11 Abingdon Sq")?.name).toBe("abingdon square");
    expect(parseStreet(null)).toBeNull();
  });

  it("matches names when the shorter name is inside the longer one", () => {
    expect(namesMatch("Cappone's", "CAPPONE'S SALUMERIA")).toBe(true);
    expect(namesMatch("Le B.", "LE B NYC")).toBe(true);
    expect(namesMatch("St Tropez", "ST. TROPEZ")).toBe(true);
    expect(namesMatch("Dante Aperitivo", "DANTE WEST VILLAGE")).toBe(false);
    expect(namesMatch("Le B.", "LE BAIN / BOOM / THE ROOFTOP")).toBe(false);
  });

  it("turns an MCP merchant into a venue", () => {
    const v = toBiltVenue({
      merchant_catalog_id: "abc",
      name: "Serafina Meatpacking",
      address: { street: "7 9th Ave" },
      distance_miles: 0.3,
      is_dining_partner: true,
      offers: [{ value: "1X", value_type: "EARN_POINTS" }, { value: "70%", value_type: "DISCOUNT" }],
      booking: { how: "in_app" },
    });
    expect(v).toEqual({
      catalogId: "abc",
      name: "Serafina Meatpacking",
      street: "7 9th Ave",
      distanceMiles: 0.3,
      isPartner: true,
      pointsRate: 1,
      bookingHow: "in_app",
    });
    expect(toBiltVenue({ name: "No id" })).toBeNull();
  });

  it("treats an omnisearch result with a points rate as a partner", () => {
    const partner = toBiltVenue({ merchant_catalog_id: "x", name: "St Tropez West Village", offers: [{ value: "3X", value_type: "EARN_POINTS" }] });
    expect(partner?.isPartner).toBe(true);
    const other = toBiltVenue({ merchant_catalog_id: "y", name: "No points", offers: [] });
    expect(other?.isPartner).toBe(false);
    expect(namesMatch("St Tropez West Village", "ST. TROPEZ")).toBe(true);
  });
});

describe("matchVenues", () => {
  const matched = matchVenues(bilt, ours);

  it("matches all 11 partner places to the right Bilt venue", () => {
    const pairs = Object.fromEntries([...matched].map(([placeId, v]) => [placeId, v.catalogId]));
    expect(pairs).toEqual({
      "st-tropez": "b-st-tropez",
      cappones: "b-cappones",
      stafili: "b-stafili",
      "la-devozione": "b-la-devozione",
      serafina: "b-serafina",
      "le-b": "b-le-b",
      dnd: "b-dnd",
      dante: "b-dante",
      marys: "b-marys",
      cleo: "b-cleo",
      rh: "b-rh",
    });
  });

  it("does not match places with a similar name at another address", () => {
    expect(matched.has("le-bain")).toBe(false);
    expect(matched.has("dante-wv")).toBe(false);
  });

  it("rejects a name match when the distances disagree", () => {
    const far = { ...bilt[4], distanceMiles: 2 };
    expect(matchScore(far, ours[3], { distanceMetresByPlace: { "la-devozione": 100 } })).toBe(0);
    const near = { ...bilt[4], distanceMiles: 0.1 };
    expect(matchScore(near, ours[3], { distanceMetresByPlace: { "la-devozione": 150 } })).toBeGreaterThan(0);
  });
});

describe("applyBiltRates", () => {
  const updated = applyBiltRates(ours, matchVenues(bilt, ours));
  const byId = Object.fromEntries(updated.map((p) => [p.id, p]));

  it("uses Bilt's rate for partners", () => {
    expect(byId["st-tropez"].partner?.bilt_points_rate).toBe(3);
    expect(byId["serafina"].partner?.bilt_points_rate).toBe(1);
    expect(byId["st-tropez"].partner?.confirmed).toBe(true);
  });

  it("removes Bilt points from places that Bilt says are not partners", () => {
    for (const id of ["le-b", "dnd", "dante", "marys", "cleo", "rh"]) expect(byId[id].partner).toBeNull();
  });

  it("keeps our data for places Bilt did not return", () => {
    expect(byId["le-bain"]).toBe(ours[11]);
    expect(byId["dante-wv"].partner?.bilt_points_rate).toBe(4);
  });

  it("keeps our perk", () => {
    const withPerk = { ...ours[0], partner: { ...ours[0].partner!, perk: "Free dessert", perk_value_cents: 600 } };
    const [p] = applyBiltRates([withPerk], new Map([["st-tropez", bilt[0]]]));
    expect(p.partner?.perk).toBe("Free dessert");
    expect(p.partner?.perk_value_cents).toBe(600);
  });
});

describe("withBiltRates", () => {
  it("matches only places near the search point and keeps the rest", () => {
    const farAway = { ...ours[0], id: "far", name: "ST. TROPEZ" };
    const distanceTo = (p: PlaceWithRewards) => (p.id === "far" ? 5000 : 100);
    const { places, venueByPlace } = withBiltRates([ours[0], farAway], [bilt[0]], distanceTo);
    expect(venueByPlace.get("st-tropez")?.catalogId).toBe("b-st-tropez");
    expect(places[0].partner?.bilt_points_rate).toBe(3);
    expect(places[1]).toBe(farAway);
  });

  it("changes nothing without Bilt results", () => {
    const { places } = withBiltRates(ours, [], () => 0);
    expect(places).toEqual(ours);
  });
});
