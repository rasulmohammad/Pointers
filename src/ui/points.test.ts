import { describe, expect, it } from "vitest";
import { typicalSpendCents } from "../lib/ranking";
import { estimateBiltPoints, formatPoints } from "./points";

describe("estimateBiltPoints", () => {
  it("is typical spend in dollars times the rate", () => {
    expect(estimateBiltPoints("Pizza", 3)).toBe(Math.round((typicalSpendCents("Pizza") / 100) * 3));
  });
  it("is 0 for a place that is not a partner", () => {
    expect(estimateBiltPoints("Pizza", null)).toBe(0);
  });
  it("uses the default spend for an unknown cuisine", () => {
    expect(estimateBiltPoints(null, 2)).toBe(Math.round((typicalSpendCents(null) / 100) * 2));
  });
});

describe("formatPoints", () => {
  it("rounds and adds separators", () => {
    expect(formatPoints(74.6)).toBe("75");
    expect(formatPoints(1200)).toBe("1,200");
  });
});
