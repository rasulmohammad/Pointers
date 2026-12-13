import { describe, expect, it } from "vitest";
import { runAutopilot, DEFAULT_LIMITS } from "./autopilot";
import {
  busyToTraffic,
  nyDayOfWeek,
  PEAK_VISITS,
  pickBusyPlace,
  stringRows,
  toBusyPlace,
  type BusyPlace,
  type BusySnapshot,
  type LiveBusyResponse,
} from "./busy-times";
import { merchantData } from "./session";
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

describe("live busy times from String", () => {
  it("reads a String place row, and skips a row with no place ID", () => {
    const row = {
      placeId: "p1",
      name: "Sample Bistro",
      address: "1 Test St",
      openStatus: "Closed · Opens 10 AM",
      rating: 4.5,
      reviewCount: 3487,
      popularTimes: [{ dayOfWeek: 7, hours: [{ hour: 12, typicalPct: 40 }] }, { dayOfWeek: 9, hours: [] }],
      liveBusyness: null,
    };
    const place = toBusyPlace(stringRows({ data: [row] })[0]);
    expect(place).toMatchObject({ placeId: "p1", openStatus: "Closed · Opens 10 AM", rating: 4.5, reviewCount: 3487 });
    expect(place?.popularTimes.map((d) => d.dayOfWeek)).toEqual([7]);
    expect(toBusyPlace({ name: "No ID" })).toBeNull();
  });

  it("the console uses a live reply over the saved file and says it is live", () => {
    const live: LiveBusyResponse = {
      fetched_at: "2026-12-13T18:00:00.000Z",
      source: "test",
      place: { ...sample, liveBusyness: { pct: 35, text: "Not too busy", day: "Sunday", hour: 13 }, rating: 4.5, reviewCount: 120 },
    };
    const data = merchantData(7, live);
    expect(data.merchant.name).toBe("Sample Bistro");
    expect(data.traffic).toEqual(busyToTraffic(sample, 7));
    expect(data.traffic_source?.live).toBe(true);
    expect(data.traffic_source?.label).toMatch(/live through String/);
    expect(data.traffic_source?.detail).toMatch(/35% busy now/);
    expect(data.traffic_source?.detail).toMatch(/simulated/);
  });

  it("the console keeps the saved data when the live reply has too little for the day", () => {
    const live: LiveBusyResponse = { fetched_at: "2026-12-13T18:00:00.000Z", source: "test", place: { ...sample, popularTimes: [] } };
    expect(merchantData(7, live).traffic_source?.live).toBeUndefined();
  });
});
