import { describe, expect, it } from "vitest";
import { fakePlacesResponse } from "../../lib/fakes";
import type { RankedPlace } from "../lib/ranking";
import { fakeEventResponse } from "./fixtures";
import type { GeoPoint } from "./location";
import { computeNearby } from "./nearby";
import {
  TEXT_DWELL_MS,
  TEXT_RADIUS_METRES,
  VISIT_DWELL_MS,
  initialVisitState,
  loadDontAsk,
  nudgeReason,
  nudgeWhere,
  pickNudge,
  reasonText,
  saveDontAsk,
  stepVisit,
} from "./nudges";

const { places, cards } = fakePlacesResponse;
const T0 = Date.parse("2026-12-12T20:00:00Z"); // Sat 3 p.m. New York

function pt(lat: number, lng: number, seconds: number): GeoPoint {
  return { lat, lng, accuracy: 8, timestamp: T0 + seconds * 1000, source: "replay" };
}

// Walking north on 9th Ave toward Ruby's Kitchen (p1, 40.7424, -74.0061).
const walkNorth = [pt(40.7405, -74.0061, 0), pt(40.7408, -74.0061, 10), pt(40.7411, -74.0061, 20)];
const rankedNorth = computeNearby({ history: walkNorth, places, cards, linkedCardIds: ["c1"] }).ranked;

describe("pickNudge", () => {
  it("picks Ruby's, a Bilt partner within 400 m", () => {
    expect(pickNudge(rankedNorth, new Set(), new Set())?.place.id).toBe("p1");
  });

  it("sends one time for each place in each walk", () => {
    expect(pickNudge(rankedNorth, new Set(["p1"]), new Set())).toBeNull();
  });

  it("respects Don't ask here", () => {
    expect(pickNudge(rankedNorth, new Set(), new Set(["p1"]))).toBeNull();
  });

  it("also nudges for a partner behind", () => {
    const walkSouth = [...walkNorth].reverse().map((p, i) => ({ ...p, timestamp: T0 + i * 10_000 }));
    const ranked = computeNearby({ history: walkSouth, places, cards, linkedCardIds: ["c1"] }).ranked;
    expect(pickNudge(ranked, new Set(), new Set())?.place.id).toBe("p1");
  });

  it("also nudges while standing still", () => {
    const standing = [pt(40.7411, -74.0061, 0), pt(40.7411, -74.0061, 10), pt(40.7411, -74.0061, 20)];
    const ranked = computeNearby({ history: standing, places, cards, linkedCardIds: ["c1"] }).ranked;
    expect(pickNudge(ranked, new Set(), new Set())?.place.id).toBe("p1");
  });

  it("nudges for a partner of any value", () => {
    const ruby = rankedNorth.find((r) => r.place.id === "p1") as RankedPlace;
    expect(pickNudge([{ ...ruby, valueCents: 1, ahead: false }], new Set(), new Set())?.place.id).toBe("p1");
  });

  it("skips places that are not partners, and closed places", () => {
    const ruby = rankedNorth.find((r) => r.place.id === "p1") as RankedPlace;
    const notPartner = { ...ruby, place: { ...ruby.place, partner: null } };
    expect(pickNudge([notPartner], new Set(), new Set())).toBeNull();
    expect(pickNudge([{ ...ruby, open: false }], new Set(), new Set())).toBeNull();
  });
});

describe("nudge text", () => {
  const ruby = rankedNorth.find((r) => r.place.id === "p1") as RankedPlace;

  it("names the Bilt rate, the best card and the perk", () => {
    expect(nudgeReason(ruby)).toBe("3x Bilt points plus 4x on your Demo Dining Card, and free dessert.");
  });

  it("says how far ahead", () => {
    expect(nudgeWhere(ruby)).toMatch(/^\d+ min ahead$/);
  });
});

describe("fake event response", () => {
  it("nudges above the threshold and not below", () => {
    expect(fakeEventResponse({ member_id: "m1", place_id: "p1", kind: "near_partner", value_cents: 900 }).nudged).toBe(true);
    expect(fakeEventResponse({ member_id: "m1", place_id: "p1", kind: "near_partner", value_cents: 100 }).nudged).toBe(false);
    expect(fakeEventResponse({ member_id: "m1", place_id: "p1", kind: "visited", value_cents: 900 }).nudged).toBe(false);
  });
});

describe("stepVisit", () => {
  // Ruby's Kitchen. 0.0001 degree of latitude is about 11 m.
  const atRuby = (seconds: number) => pt(40.7425, -74.0061, seconds);

  function run(points: GeoPoint[]) {
    let state = initialVisitState;
    const visits: string[] = [];
    const reported = new Set<string>();
    for (const p of points) {
      const ranked = computeNearby({ history: [p], places, cards, linkedCardIds: [] }).ranked;
      const step = stepVisit(state, p, ranked, reported);
      state = step.state;
      if (step.visited) {
        visits.push(step.visited);
        reported.add(step.visited);
      }
    }
    return visits;
  }

  it("counts a stay of 2 minutes within 25 m as a visit, one time", () => {
    const points = Array.from({ length: 16 }, (_, i) => atRuby(i * 10)); // 0 to 150 s
    expect(run(points)).toEqual(["p1"]);
  });

  it("does not count walking past", () => {
    const points = [atRuby(0), atRuby(30), pt(40.7445, -74.0061, 60), atRuby(90), atRuby(150)];
    expect(run(points)).toEqual([]);
  });

  it("needs the full dwell time", () => {
    expect(run([atRuby(0), atRuby(VISIT_DWELL_MS / 1000 - 1)])).toEqual([]);
  });
});

describe("stepVisit with the text rule (200 m, 1 minute)", () => {
  // 0.0013 degree of latitude south of Ruby's Kitchen is about 145 m. 0.0022 is about 245 m.
  const near = (seconds: number) => pt(40.7411, -74.0061, seconds);
  const far = (seconds: number) => pt(40.7402, -74.0061, seconds);

  function run(points: GeoPoint[]) {
    let state = initialVisitState;
    const hits: string[] = [];
    const reported = new Set<string>();
    for (const p of points) {
      const ranked = computeNearby({ history: [p], places, cards, linkedCardIds: [] }).ranked;
      const step = stepVisit(state, p, ranked, reported, TEXT_RADIUS_METRES, TEXT_DWELL_MS, true);
      state = step.state;
      if (step.visited) {
        hits.push(step.visited);
        reported.add(step.visited);
      }
    }
    return hits;
  }

  it("uses 200 m", () => {
    expect(TEXT_RADIUS_METRES).toBe(200);
  });

  it("fires one time after a stay of 1 minute about 145 m from the partner", () => {
    const points = Array.from({ length: 10 }, (_, i) => near(i * 10)); // 0 to 90 s
    expect(run(points)).toEqual(["p1"]);
  });

  it("does not fire before 1 minute", () => {
    expect(run([near(0), near(TEXT_DWELL_MS / 1000 - 1)])).toEqual([]);
  });

  it("does not fire for a stay more than 200 m away", () => {
    expect(run([far(0), far(30), far(90)])).toEqual([]);
  });
});

describe("stepVisit sticky target (text rule)", () => {
  // Two partners at almost the same distance. Indoor GPS drift swaps which one is closer.
  const [a, b] = places.filter((p) => p.partner).slice(0, 2);
  const row = (place: (typeof places)[number], distanceMetres: number) =>
    ({ place, distanceMetres, valueCents: 0, ahead: false, open: null, bestCard: null, score: 0 }) as RankedPlace;
  // Seconds 0 to 90. A is closer on even steps, B on odd steps.
  const steps = Array.from({ length: 10 }, (_, i) => ({
    point: pt(0, 0, i * 10),
    ranked: i % 2 === 0 ? [row(a, 150), row(b, 160)] : [row(a, 165), row(b, 155)],
  }));

  function run(sticky: boolean, input = steps) {
    let state = initialVisitState;
    const hits: string[] = [];
    for (const s of input) {
      const step = stepVisit(state, s.point, s.ranked, new Set(hits), TEXT_RADIUS_METRES, TEXT_DWELL_MS, sticky);
      state = step.state;
      if (step.visited) hits.push(step.visited);
    }
    return hits;
  }

  it("keeps the first closest partner while it stays in range, and fires after 1 minute", () => {
    expect(run(true)).toEqual([a.id]);
  });

  it("without sticky, the swaps reset the timer and nothing fires", () => {
    expect(run(false)).toEqual([]);
  });

  it("switches to the closest partner when the target leaves the range", () => {
    const input = Array.from({ length: 10 }, (_, i) => ({
      point: pt(0, 0, i * 10),
      ranked: i === 0 ? [row(a, 150), row(b, 160)] : [row(a, 250), row(b, 160)],
    }));
    // A is out of range from 10 s. B is the target from 10 s and fires at 70 s.
    expect(run(true, input)).toEqual([b.id]);
  });
});

describe("reasonText", () => {
  it("explains each limit in plain words", () => {
    expect(reasonText("member_limit_reached")).toMatch(/too many offers/i);
    expect(reasonText("quiet_hours")).toMatch(/quiet hours/i);
    expect(reasonText("rule_cooldown")).toMatch(/7 days/);
    expect(reasonText("daily_limit_reached")).toMatch(/daily limit/i);
    expect(reasonText("value_too_low")).toMatch(/\$3/);
  });

  it("shows an unknown code as it is", () => {
    expect(reasonText("something_new")).toBe("something_new");
  });
});

describe("Don't ask here storage", () => {
  it("round-trips the place ids", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    saveDontAsk(new Set(["p1", "p5"]), storage);
    expect([...loadDontAsk(storage)]).toEqual(["p1", "p5"]);
  });
});
