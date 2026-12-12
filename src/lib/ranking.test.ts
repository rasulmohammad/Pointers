import { describe, expect, it } from "vitest";
import type { Card, PlaceWithRewards } from "../../lib/contract";
import { fakeCards, fakePlacesResponse } from "../../lib/fakes";
import {
  D0_METRES,
  DEFAULT_S_HAT_CENTS,
  V_POINT_CENTS,
  bestCardRate,
  isOpenNow,
  placeValueCents,
  rankPlaces,
  rankScore,
} from "./ranking";

const ALWAYS_OPEN = {
  mon: [{ open: "00:00", close: "23:59" }],
  tue: [{ open: "00:00", close: "23:59" }],
  wed: [{ open: "00:00", close: "23:59" }],
  thu: [{ open: "00:00", close: "23:59" }],
  fri: [{ open: "00:00", close: "23:59" }],
  sat: [{ open: "00:00", close: "23:59" }],
  sun: [{ open: "00:00", close: "23:59" }],
};

function place(id: string, lat: number, lng: number, extra: Partial<PlaceWithRewards> = {}): PlaceWithRewards {
  return {
    id,
    name: id,
    address: "",
    lat,
    lng,
    cuisine: "American",
    hours: ALWAYS_OPEN,
    health_grade: "A",
    source: "test",
    partner: {
      place_id: id,
      bilt_points_rate: 3,
      perk: "Free dessert",
      perk_value_cents: 600,
      accepts_bilt_cash: true,
      confirmed: false,
      source_url: null,
    },
    specials: [],
    ...extra,
  };
}

const here = { lat: 40.74, lng: -74.0 };
// Sat Dec 12 2026, 3 p.m. in New York.
const now = new Date("2026-12-12T20:00:00Z");
const cards: Card[] = fakeCards;

describe("value", () => {
  it("matches the formula by hand", () => {
    // American: s_hat = $30. Bilt 3x + card 4x = 7 points per dollar. 30 * 7 * 1.5 = 315 cents. Plus perk 600.
    const value = placeValueCents(place("a", 40.74, -74.0), 4);
    expect(value).toBeCloseTo(30 * 7 * V_POINT_CENTS + 600);
    expect(value).toBeCloseTo(915);
  });

  it("adds an offer", () => {
    expect(placeValueCents(place("a", 40.74, -74.0), 4, 250)).toBeCloseTo(1165);
  });

  it("gives no Bilt points or perk to a place that is not a partner", () => {
    const value = placeValueCents(place("n", 40.74, -74.0, { partner: null, cuisine: null }), 2);
    expect(value).toBeCloseTo((DEFAULT_S_HAT_CENTS / 100) * 2 * V_POINT_CENTS);
  });

  it("uses the best dining rate among linked cards only", () => {
    expect(bestCardRate(cards, ["c2", "c3"]).rate).toBe(2);
    expect(bestCardRate(cards, ["c1", "c3"]).card?.id).toBe("c1");
    expect(bestCardRate(cards, []).rate).toBe(0);
  });

  it("counts an unknown card rate as 0", () => {
    const unknown: Card = { id: "x", name: "X", earn_rates: { dining: null, grocery: null, other: null }, source_url: null };
    expect(bestCardRate([unknown], ["x"]).rate).toBe(0);
  });
});

describe("rank", () => {
  it("ranks a place ahead above a place of the same value behind", () => {
    const ahead = place("ahead", 40.741, -74.0); // about 111 m north
    const behind = place("behind", 40.739, -74.0); // about 111 m south
    const ranked = rankPlaces([behind, ahead], {
      here,
      heading: 0, // walking north
      cards,
      linkedCardIds: ["c1"],
      now,
    });
    expect(ranked.map((r) => r.place.id)).toEqual(["ahead", "behind"]);
    expect(ranked[0].valueCents).toBeCloseTo(ranked[1].valueCents);
    expect(ranked[0].score / ranked[1].score).toBeCloseTo(1.5, 1);
  });

  it("does not favor either place when the member is standing still", () => {
    const ahead = place("ahead", 40.741, -74.0);
    const behind = place("behind", 40.739, -74.0);
    const ranked = rankPlaces([ahead, behind], { here, heading: null, cards, linkedCardIds: ["c1"], now });
    expect(ranked.every((r) => !r.ahead)).toBe(true);
    expect(ranked[0].score).toBeCloseTo(ranked[1].score, 0);
  });

  it("gives a closed place rank 0", () => {
    expect(rankScore(1000, 50, false, true)).toBe(0);
    const closed = place("closed", 40.7401, -74.0, { hours: { sat: [{ open: "08:00", close: "09:00" }] } });
    const [r] = rankPlaces([closed], { here, heading: null, cards, linkedCardIds: [], now });
    expect(r.open).toBe(false);
    expect(r.score).toBe(0);
  });

  it("treats unknown hours as open", () => {
    const unknown = place("u", 40.7401, -74.0, { hours: null });
    const [r] = rankPlaces([unknown], { here, heading: null, cards, linkedCardIds: [], now });
    expect(r.open).toBeNull();
    expect(r.score).toBeGreaterThan(0);
  });

  it("falls off with distance as exp(-d / 300)", () => {
    expect(rankScore(1000, D0_METRES, true, false)).toBeCloseTo(1000 / Math.E);
  });

  it("leaves out places beyond 400 m", () => {
    const far = place("far", 40.745, -74.0); // about 555 m
    expect(rankPlaces([far], { here, heading: null, cards, linkedCardIds: [], now })).toEqual([]);
  });

  it("ranks the fake places from lib/fakes without errors", () => {
    const ranked = rankPlaces(fakePlacesResponse.places, {
      here: { lat: 40.7424, lng: -74.0061 },
      heading: null,
      cards: fakePlacesResponse.cards,
      linkedCardIds: ["c1"],
      now,
    });
    expect(ranked.length).toBeGreaterThan(0);
    expect(ranked[0].place.id).toBe("p1"); // Ruby's: 3x partner with a perk, at the start point
  });
});

describe("isOpenNow (New York time)", () => {
  const hours = { sat: [{ open: "09:00", close: "23:00" }], fri: [{ open: "18:00", close: "02:00" }] };

  it("is open inside the hours", () => {
    expect(isOpenNow(hours, new Date("2026-12-12T20:00:00Z"))).toBe(true); // Sat 3 p.m.
  });

  it("is closed before opening", () => {
    expect(isOpenNow(hours, new Date("2026-12-12T13:30:00Z"))).toBe(false); // Sat 8:30 a.m.
  });

  it("is open after midnight on hours from the day before", () => {
    expect(isOpenNow(hours, new Date("2026-12-12T06:00:00Z"))).toBe(true); // Sat 1 a.m., Friday hours
  });

  it("is null when hours are unknown", () => {
    expect(isOpenNow(null, now)).toBeNull();
  });
});
