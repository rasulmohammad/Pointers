import { describe, expect, it } from "vitest";
import { runAutopilot, DEFAULT_LIMITS } from "./autopilot";
import { busyToTraffic, nyDayOfWeek, PEAK_VISITS, pickBusyPlace, type BusyPlace, type BusySnapshot } from "./busy-times";
import { fakeInventory } from "./live-data";

// A made-up sample in the shape String documents. Not real data.
const pcts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 20, 55, 60, 30, 15, 12, 25, 70, 100, 85, 50, 20, 0];
const sample: BusyPlace = {
  placeId: "sample",
  name: "Sample Bistro",
  address: "1 Test St",
  popularTimes: [
    { dayOfWeek: 7, hours: pcts.map((typicalPct, hour) => ({ hour, typicalPct })) },
    { dayOfWeek: 1, hours: [{ hour: 12, typicalPct: 40 }] },
  ],
  liveBusyness: null,
};

describe("busy times", () => {
  it("turns Google's busy times into visits for the open hours", () => {
    const t = busyToTraffic(sample, 7)!;
    expect(t[0]).toEqual({ hour: 11, expected_visits: Math.round(0.2 * PEAK_VISITS) });
    expect(t[t.length - 1].hour).toBe(22);
    expect(Math.max(...t.map((x) => x.expected_visits))).toBe(PEAK_VISITS);
  });

  it("falls back when a day has too little data or is missing", () => {
    expect(busyToTraffic(sample, 1)).toBeNull();
    expect(busyToTraffic(sample, 3)).toBeNull();
    const empty: BusySnapshot = { fetched_at: null, source: "", places: [], plain_fetch_found_busy_times: null };
    expect(pickBusyPlace(empty, 7)).toBeNull();
  });

  it("drops hours after midnight and bad values", () => {
    const odd: BusyPlace = {
      ...sample,
      popularTimes: [{ dayOfWeek: 7, hours: [{ hour: 18, typicalPct: 50 }, { hour: 19, typicalPct: 140 }, { hour: 20, typicalPct: -5 }, { hour: 25, typicalPct: 90 }, { hour: 21, typicalPct: 30 }] }],
    };
    const t = busyToTraffic(odd, 7)!;
    expect(t.map((x) => x.hour)).toEqual([18, 19, 20, 21]);
    expect(t[1].expected_visits).toBe(PEAK_VISITS);
    expect(t[2].expected_visits).toBe(0);
  });

  it("the agent and autopilot run on real-shaped traffic", () => {
    const traffic = busyToTraffic(sample, 7)!;
    const day = runAutopilot({ merchantName: "Sample", traffic, inventory: fakeInventory, limits: DEFAULT_LIMITS, now: 22 });
    expect(day.spentCents).toBeLessThanOrEqual(DEFAULT_LIMITS.budgetCents);
  });

  it("knows the day of the week in New York", () => {
    expect(nyDayOfWeek(new Date("2026-12-13T15:00:00Z"))).toBe(7);
    expect(nyDayOfWeek(new Date("2026-12-14T03:00:00Z"))).toBe(7);
  });
});
