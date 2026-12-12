import { describe, expect, it } from "vitest";
import { formatRate, formatUsd, formatWalk } from "./format";

describe("formatUsd", () => {
  it("drops cents for whole dollars", () => expect(formatUsd(400)).toBe("$4"));
  it("keeps two decimals otherwise", () => expect(formatUsd(420)).toBe("$4.20"));
  it("adds thousands separators", () => expect(formatUsd(123400)).toBe("$1,234"));
});

describe("formatWalk", () => {
  it("says Here below one minute", () => expect(formatWalk(30)).toBe("Here"));
  it("rounds to minutes", () => expect(formatWalk(160)).toBe("2 min walk"));
});

describe("formatRate", () => {
  it("formats whole rates", () => expect(formatRate(3)).toBe("3x"));
  it("formats half rates", () => expect(formatRate(1.5)).toBe("1.5x"));
});
