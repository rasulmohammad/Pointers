import { describe, expect, it } from "vitest";
import { fakePlacesResponse } from "../../lib/fakes";
import type { GeoPoint } from "./location";
import { MAX_LIST_ROWS, computeNearby, pushHistory, shouldAutoStart, toPlaceCardData, visibleRows, whichPlaceChoices, placesToDraw } from "./nearby";

const { places, cards } = fakePlacesResponse;

// Sat Dec 12 2026, 3 p.m. New York. Fake places are open 09:00 to 23:00 on Saturday.
const T0 = Date.parse("2026-12-12T20:00:00Z");

function at(lat: number, lng: number, seconds: number): GeoPoint {
  return { lat, lng, accuracy: 10, timestamp: T0 + seconds * 1000, source: "replay" };
}

describe("pushHistory", () => {
  it("keeps the last 3 points", () => {
    let h: GeoPoint[] = [];
    for (let i = 0; i < 5; i++) h = pushHistory(h, at(40.74, -74.0, i));
    expect(h.map((p) => p.timestamp)).toEqual([T0 + 2000, T0 + 3000, T0 + 4000]);
  });
});

describe("computeNearby", () => {
  it("is empty before the first position", () => {
    expect(computeNearby({ history: [], places, cards, linkedCardIds: ["c1"] }).ranked).toEqual([]);
  });

  it("ranks Ruby's first at Chelsea Market", () => {
    const { ranked } = computeNearby({ history: [at(40.7424, -74.0061, 0)], places, cards, linkedCardIds: ["c1"] });
    expect(ranked[0].place.id).toBe("p1");
  });

  it("gives the same result for the same positions (replay equals live)", () => {
    const walk = [at(40.742, -74.006, 0), at(40.7421, -74.006, 10), at(40.7422, -74.006, 20)];
    const a = computeNearby({ history: walk, places, cards, linkedCardIds: ["c1"] });
    const b = computeNearby({ history: walk.map((p) => ({ ...p, source: "live" as const })), places, cards, linkedCardIds: ["c1"] });
    expect(a.ranked.map((r) => [r.place.id, r.score])).toEqual(b.ranked.map((r) => [r.place.id, r.score]));
    expect(a.heading).not.toBeNull();
  });

  it("uses the position time for open now", () => {
    // 4 a.m. Saturday New York: every fake place is closed.
    const night: GeoPoint = { ...at(40.7424, -74.0061, 0), timestamp: Date.parse("2026-12-12T09:00:00Z") };
    const { ranked } = computeNearby({ history: [night], places, cards, linkedCardIds: ["c1"] });
    expect(ranked.length).toBeGreaterThan(0);
    expect(ranked.every((r) => r.open === false && r.score === 0)).toBe(true);
  });
});

describe("visibleRows", () => {
  const night: GeoPoint = { ...at(40.7424, -74.0061, 0), timestamp: Date.parse("2026-12-12T09:00:00Z") };
  const closedRanked = computeNearby({ history: [night], places, cards, linkedCardIds: ["c1"] }).ranked;

  it("hides closed places by default", () => {
    expect(visibleRows(closedRanked, false)).toEqual([]);
  });

  it("shows closed places at the end when the toggle is on", () => {
    expect(visibleRows(closedRanked, true).length).toBe(closedRanked.length);
  });

  it("shows at most MAX_LIST_ROWS open places", () => {
    const many = Array.from({ length: 30 }, () => computeNearby({ history: [at(40.7424, -74.0061, 0)], places, cards, linkedCardIds: [] }).ranked[0]);
    expect(visibleRows(many, false).length).toBe(MAX_LIST_ROWS);
  });
});

describe("toPlaceCardData", () => {
  it("maps a partner with the best card and an Estimated flag", () => {
    const { ranked } = computeNearby({ history: [at(40.7424, -74.0061, 0)], places, cards, linkedCardIds: ["c1", "c3"] });
    const card = toPlaceCardData(ranked[0]);
    expect(card).toMatchObject({
      id: "p1",
      biltPointsRate: 3,
      perk: "Free dessert",
      bestCard: { name: "Demo Dining Card", rate: 4 },
      confirmed: false,
      simulated: true,
      openNow: true,
    });
    expect(Number.isInteger(card.valueCents)).toBe(true);
  });

  it("shows no Bilt rate for a place that is not a partner", () => {
    const { ranked } = computeNearby({ history: [at(40.7424, -74.0061, 0)], places, cards, linkedCardIds: ["c1"] });
    const nonPartner = ranked.find((r) => r.place.partner === null)!;
    expect(toPlaceCardData(nonPartner)).toMatchObject({ biltPointsRate: null, perk: null, confirmed: true });
  });
});

describe("whichPlaceChoices", () => {
  const ranked = computeNearby({ history: [at(40.7424, -74.0061, 0)], places, cards, linkedCardIds: ["c1"] }).ranked;
  const here = (accuracy: number, source: GeoPoint["source"] = "live"): GeoPoint => ({ ...at(40.7424, -74.0061, 0), accuracy, source });

  it("asks nothing when accuracy is 30 m or better", () => {
    expect(whichPlaceChoices(ranked, here(30))).toEqual([]);
  });

  it("offers the nearest 2 or 3 open places when accuracy is worse than 30 m", () => {
    const choices = whichPlaceChoices(ranked, here(200));
    expect(choices.length).toBeGreaterThanOrEqual(2);
    expect(choices.length).toBeLessThanOrEqual(3);
    expect(choices[0].id).toBe("p1");
    expect(choices.map((c) => c.distanceM)).toEqual([...choices.map((c) => c.distanceM)].sort((a, b) => a - b));
  });

  it("asks nothing for a replay or a manual spot", () => {
    expect(whichPlaceChoices(ranked, here(200, "replay"))).toEqual([]);
    expect(whichPlaceChoices(ranked, here(200, "manual"))).toEqual([]);
  });
});

describe("shouldAutoStart", () => {
  it("starts location by itself when the member allowed it and nothing runs yet", () => {
    expect(shouldAutoStart({ locationOptIn: true, status: "idle" })).toBe(true);
  });
  it("waits for a tap when location is off or already running or failed", () => {
    expect(shouldAutoStart({ locationOptIn: false, status: "idle" })).toBe(false);
    expect(shouldAutoStart({ locationOptIn: true, status: "asking" })).toBe(false);
    expect(shouldAutoStart({ locationOptIn: true, status: "live" })).toBe(false);
    expect(shouldAutoStart({ locationOptIn: true, status: "error" })).toBe(false);
  });
});

describe("placesToDraw", () => {
  const top = { id: "top", top: true, lat: 40.741869, lng: -74.004713 };
  const sameSpot = { id: "same", top: false, lat: 40.741869, lng: -74.004713 };
  const tenMetres = { id: "ten", top: false, lat: 40.741869 + 0.00009, lng: -74.004713 };
  const nextBlock = { id: "far", top: false, lat: 40.7428, lng: -74.0047 };

  it("hides places under the red pin of the top place", () => {
    expect(placesToDraw([sameSpot, top, tenMetres, nextBlock]).map((p) => p.id)).toEqual(["top", "far"]);
  });
  it("draws every place when there is no top place", () => {
    const places = [{ ...top, top: false }, sameSpot, nextBlock];
    expect(placesToDraw(places)).toHaveLength(3);
  });
});
