import { describe, expect, it } from "vitest";
import { angleBetween, bearing, isAhead, walkingDistance, walkingHeading, type TimedPoint } from "./geo";

// About 111 m per 0.001 degree of latitude.
const here = { lat: 40.74, lng: -74.0 };
const north = { lat: 40.741, lng: -74.0 };
const south = { lat: 40.739, lng: -74.0 };

/** Points walking north at about 1.1 m/s, 10 s apart. */
const walkingNorth: TimedPoint[] = [
  { lat: 40.7398, lng: -74.0, timestamp: 0 },
  { lat: 40.7399, lng: -74.0, timestamp: 10_000 },
  { lat: 40.74, lng: -74.0, timestamp: 20_000 },
];

describe("walkingDistance", () => {
  it("gives about 111 m for 0.001 degree of latitude", () => {
    expect(walkingDistance(here, north)).toBeGreaterThan(110);
    expect(walkingDistance(here, north)).toBeLessThan(112);
  });

  it("is 0 for the same point", () => {
    expect(walkingDistance(here, here)).toBe(0);
  });
});

describe("bearing and angleBetween", () => {
  it("north is about 0 and south is about 180", () => {
    expect(bearing(here, north)).toBeCloseTo(0, 0);
    expect(bearing(here, south)).toBeCloseTo(180, 0);
  });

  it("wraps around 360", () => {
    expect(angleBetween(350, 10)).toBe(20);
    expect(angleBetween(10, 350)).toBe(20);
  });
});

describe("walkingHeading", () => {
  it("is north when walking north", () => {
    expect(walkingHeading(walkingNorth)).toBeCloseTo(0, 0);
  });

  it("uses only the last 3 positions", () => {
    const old: TimedPoint = { lat: 40.75, lng: -74.0, timestamp: -60_000 };
    expect(walkingHeading([old, ...walkingNorth])).toBeCloseTo(0, 0);
  });

  it("is null below walking speed", () => {
    const standing: TimedPoint[] = [
      { lat: 40.74, lng: -74.0, timestamp: 0 },
      { lat: 40.74001, lng: -74.0, timestamp: 10_000 },
      { lat: 40.74002, lng: -74.0, timestamp: 20_000 },
    ];
    expect(walkingHeading(standing)).toBeNull();
  });

  it("is null with fewer than 2 positions", () => {
    expect(walkingHeading([walkingNorth[0]])).toBeNull();
  });
});

describe("isAhead", () => {
  it("is true for a place in the walking direction", () => {
    expect(isAhead(0, here, north)).toBe(true);
  });

  it("is false for a place behind", () => {
    expect(isAhead(0, here, south)).toBe(false);
  });

  it("is true at 40 degrees off and false at 50 degrees off", () => {
    const at40 = { lat: here.lat + 0.001 * Math.cos((40 * Math.PI) / 180), lng: here.lng + 0.0013 * Math.sin((40 * Math.PI) / 180) };
    const at50 = { lat: here.lat + 0.001 * Math.cos((50 * Math.PI) / 180), lng: here.lng + 0.0013 * Math.sin((50 * Math.PI) / 180) };
    expect(isAhead(0, here, at40)).toBe(true);
    expect(isAhead(0, here, at50)).toBe(false);
  });

  it("is always false below walking speed (heading null)", () => {
    expect(isAhead(null, here, north)).toBe(false);
  });

  it("is false when the member is at the place", () => {
    expect(isAhead(0, here, { lat: here.lat + 0.00002, lng: here.lng })).toBe(false);
  });
});
