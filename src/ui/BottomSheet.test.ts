import { describe, expect, it } from "vitest";
import { nextStop, pickStop, SHEET_PEEK, sheetHeights, sheetInset } from "./BottomSheet";

const h = sheetHeights(800); // peek 112, half 400, full 724

describe("sheetHeights", () => {
  it("has peek, half and full stops for a phone", () => {
    expect(h).toEqual({ peek: SHEET_PEEK, half: 400, full: 724 });
  });
  it("never goes below the peek height on a short screen", () => {
    const s = sheetHeights(150);
    expect(s.half).toBeGreaterThanOrEqual(SHEET_PEEK);
    expect(s.full).toBeGreaterThanOrEqual(SHEET_PEEK);
  });
});

describe("pickStop", () => {
  it("goes to the nearest stop on a slow release", () => {
    expect(pickStop(150, 0, h)).toBe("peek");
    expect(pickStop(380, 0.1, h)).toBe("half");
    expect(pickStop(650, -0.1, h)).toBe("full");
  });
  it("goes to the next stop up on a fast flick up", () => {
    expect(pickStop(150, 1, h)).toBe("half");
    expect(pickStop(420, 1, h)).toBe("full");
  });
  it("goes to the next stop down on a fast flick down", () => {
    expect(pickStop(700, -1, h)).toBe("half");
    expect(pickStop(380, -1, h)).toBe("peek");
  });
  it("stays at the ends", () => {
    expect(pickStop(724, 2, h)).toBe("full");
    expect(pickStop(112, -2, h)).toBe("peek");
  });
});

describe("sheetInset", () => {
  it("uses the stop height, and the half height at full", () => {
    expect(sheetInset("peek", 800)).toBe(112);
    expect(sheetInset("half", 800)).toBe(400);
    expect(sheetInset("full", 800)).toBe(400);
  });
});

describe("nextStop", () => {
  it("cycles peek, half, full", () => {
    expect(nextStop("peek")).toBe("half");
    expect(nextStop("half")).toBe("full");
    expect(nextStop("full")).toBe("peek");
  });
});
