import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakePlacesResponse } from "../../lib/fakes";
import { onPosition, onWalkStart, startWalk, subscribe, type GeoPoint } from "./location";
import { computeNearby, pushHistory } from "./nearby";
import { pickNudge, stepVisit, initialVisitState, type VisitState } from "./nudges";
import { parseRouteFile, startRecorder, toRouteFile, type RoutePoint } from "./recorder";
import { startReplay } from "./replay";

const { places, cards } = fakePlacesResponse;
const T0 = Date.parse("2026-12-12T20:00:00Z"); // Sat 3 p.m. New York

/** A walk north on 9th Ave to Ruby's Kitchen, then a 2.5-minute stay there. */
const WALK: GeoPoint[] = [
  ...[40.7400, 40.7403, 40.7406, 40.7409, 40.7412, 40.7415, 40.7418, 40.7421, 40.7424].map((lat, i) => ({
    lat,
    lng: -74.0061,
    accuracy: 9,
    timestamp: T0 + i * 4000,
    source: "live" as const,
  })),
  ...Array.from({ length: 16 }, (_, i) => ({
    lat: 40.7425,
    lng: -74.0061,
    accuracy: 9,
    timestamp: T0 + 40_000 + i * 10_000,
    source: "live" as const,
  })),
];

/** The same steps the app runs on each position: rank, nudge, visit. Records what it saw. */
function watchPipeline() {
  let history: GeoPoint[] = [];
  let sent = new Set<string>();
  let visited = new Set<string>();
  let visitState: VisitState = initialVisitState;
  const log: { order: string[]; nudge: string | null; visit: string | null }[] = [];

  const offWalk = onWalkStart(() => {
    history = [];
    sent = new Set();
    visited = new Set();
    visitState = initialVisitState;
  });
  const off = subscribe((p) => {
    history = pushHistory(history, p);
    const { ranked } = computeNearby({ history, places, cards, linkedCardIds: ["c1"] });
    const n = pickNudge(ranked, sent, new Set());
    if (n) sent.add(n.place.id);
    const step = stepVisit(visitState, p, ranked, visited);
    visitState = step.state;
    if (step.visited) visited.add(step.visited);
    log.push({ order: ranked.map((r) => r.place.id), nudge: n?.place.id ?? null, visit: step.visited });
  });
  return {
    log,
    stop: () => {
      off();
      offWalk();
    },
  };
}

function storage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe("record and replay", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("records live points only", () => {
    const store = storage();
    const counts: number[] = [];
    const stop = startRecorder((n) => counts.push(n), store);
    onPosition(WALK[0]);
    onPosition({ ...WALK[1], source: "replay" });
    stop();
    expect(counts).toEqual([0, 1]);
  });

  it.each([1, 2] as const)("a replay at %sx gives the same ranking, pop-up and visit as the live walk", (speed) => {
    // Live walk, recorded.
    const store = storage();
    const stopRecorder = startRecorder(undefined, store);
    const live = watchPipeline();
    startWalk();
    for (const p of WALK) onPosition(p);
    live.stop();
    stopRecorder();

    // Export, import on another device, replay.
    const route: RoutePoint[] = parseRouteFile(JSON.stringify(toRouteFile(JSON.parse(store.getItem("pointers.member.route.v1")!))));
    expect(route).toHaveLength(WALK.length);

    const replay = watchPipeline();
    const done = vi.fn();
    startReplay(route, speed, { onDone: done });
    const realMs = WALK[WALK.length - 1].timestamp - WALK[0].timestamp;
    vi.advanceTimersByTime(realMs / speed - 1);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledOnce();
    replay.stop();

    expect(replay.log).toEqual(live.log);
    expect(live.log.filter((l) => l.nudge).map((l) => l.nudge)).toEqual(["p1", "p8"]);
    expect(live.log.filter((l) => l.visit).map((l) => l.visit)).toEqual(["p1"]);
  });

  it("stop() ends the replay early", () => {
    const seen: GeoPoint[] = [];
    const off = subscribe((p) => seen.push(p));
    const handle = startReplay(WALK, 1);
    vi.advanceTimersByTime(4000);
    handle.stop();
    vi.advanceTimersByTime(600_000);
    off();
    expect(seen).toHaveLength(2);
    expect(seen.every((p) => p.source === "replay")).toBe(true);
  });

  it("rejects a file that is not a route", () => {
    expect(() => parseRouteFile("hello")).toThrow("not JSON");
    expect(() => parseRouteFile('{"points": []}')).toThrow("no route points");
  });
});
