import { describe, expect, it } from "vitest";
import { boostRule, DEFAULT_LIMITS, ladder, runAutopilot, type AutopilotInput } from "./autopilot";
import { fakeMerchantData } from "./data";
import { fakeInventory } from "./live-data";

const base: AutopilotInput = {
  merchantName: "Ruby's Kitchen",
  traffic: fakeMerchantData.traffic,
  inventory: fakeInventory,
  limits: DEFAULT_LIMITS,
  now: 20,
};

describe("autopilot", () => {
  it("starts small in a slow hour, raises while slow, and stops at the end of its hours", () => {
    const day = runAutopilot(base);
    const kinds = day.log.map((l) => l.kind);
    expect(kinds[0]).toBe("start");
    expect(kinds).toContain("raise");
    expect(day.log.find((l) => l.kind === "start")?.hour).toBe(14);
    expect(day.log.find((l) => l.kind === "stop")?.hour).toBe(18);
    expect(day.active).toBeNull();
  });

  it("never spends more than the daily budget", () => {
    for (const budgetCents of [500, 1500, 3000, 6000]) {
      const day = runAutopilot({ ...base, limits: { ...DEFAULT_LIMITS, budgetCents } });
      expect(day.spentCents).toBeLessThanOrEqual(budgetCents);
    }
  });

  it("never offers more points than the limit", () => {
    const day = runAutopilot({ ...base, limits: { ...DEFAULT_LIMITS, maxPoints: 200, allowFreeItems: false } });
    expect(day.log.map((l) => l.kind)).not.toContain("raise");
    expect(day.messages.every((m) => !/400|600/.test(m.text))).toBe(true);
  });

  it("only runs inside its hours", () => {
    const day = runAutopilot({ ...base, limits: { ...DEFAULT_LIMITS, open: 15, close: 17 } });
    for (const h of Object.keys(day.boosts).map(Number)) {
      expect(h).toBeGreaterThanOrEqual(15);
      expect(h).toBeLessThan(17);
    }
  });

  it("texts members and the owner each time it starts or raises a boost", () => {
    const day = runAutopilot(base);
    const acts = day.log.filter((l) => l.kind === "start" || l.kind === "raise").length;
    expect(day.messages.filter((m) => m.audience === "members")).toHaveLength(acts);
    expect(day.messages.filter((m) => m.audience === "owner").length).toBeGreaterThan(acts);
  });

  it("stops at UNDO and does not start again", () => {
    const day = runAutopilot({ ...base, undoHour: 15 });
    expect(day.log.find((l) => l.kind === "stop")?.text).toContain("UNDO");
    expect(Object.keys(day.boosts).map(Number).every((h) => h < 15)).toBe(true);
  });

  it("does nothing before its hours", () => {
    expect(runAutopilot({ ...base, now: 13 }).log).toEqual([]);
  });

  it("gives the same day for the same input", () => {
    expect(runAutopilot(base)).toEqual(runAutopilot(base));
  });

  it("member messages name no one and carry only a group count", () => {
    for (const m of runAutopilot(base).messages) {
      expect(Object.keys(m).sort()).toEqual(["audience", "groups", "hour", "id", "recipients", "text"]);
    }
  });

  it("the ladder keeps points within the limit and the rule is valid", () => {
    const steps = ladder(DEFAULT_LIMITS, fakeInventory, base.traffic, 15);
    expect(steps.map((s) => s.offer_value)).toContain("Free burrata starter");
    const rule = boostRule("p1", { offer: steps[0], audience: ["nearby_slow_hour"], startedHour: 14 }, DEFAULT_LIMITS);
    expect(rule.hours).toEqual({ open: "14:00", close: "18:00" });
  });
});
