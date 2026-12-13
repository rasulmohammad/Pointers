// Stress test for the autopilot: many random days, limits and stock levels.
// Each day must keep every limit, whatever the input.

import { describe, expect, it } from "vitest";
import { runAgent } from "./agent";
import { DEFAULT_LIMITS, runAutopilot, type AutopilotLimits } from "./autopilot";
import { fakeMerchantData } from "./data";
import { fakeInventory, seeded, stockLevels, ticketsBefore, type InventoryItem } from "./live-data";
import type { HourTraffic } from "./traffic";

const RUNS = 3000;
const rand = seeded(20261213);
const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];

function randomTraffic(): HourTraffic[] {
  const open = int(6, 12);
  const hours = int(2, 14);
  const shape = pick(["flat", "random", "all-slow", "all-busy", "zero", "spiky"]);
  return Array.from({ length: Math.min(hours, 24 - open) }, (_, i) => ({
    hour: open + i,
    expected_visits:
      shape === "flat" ? 20
      : shape === "all-slow" ? int(0, 3)
      : shape === "all-busy" ? int(80, 120)
      : shape === "zero" ? 0
      : shape === "spiky" ? (i % 3 === 0 ? 100 : 1)
      : int(0, 60),
  }));
}

function randomLimits(traffic: HourTraffic[]): AutopilotLimits {
  const first = traffic[0].hour;
  const last = traffic[traffic.length - 1].hour + 1;
  const open = int(first, last);
  return {
    budgetCents: pick([0, 1, 100, 500, 2000, 6000, 100000]),
    maxPoints: pick([0, 100, 200, 400, 600, 5000]),
    open,
    close: int(open, last + 2),
    allowFreeItems: rand() < 0.5,
  };
}

function randomInventory(): InventoryItem[] {
  if (rand() < 0.1) return [];
  return fakeInventory.map((item) => ({
    ...item,
    start_on_hand: int(0, 200),
    per_visit: rand() * 0.3,
    use_by_days: int(1, 5),
  }));
}

describe("autopilot stress", () => {
  it(`keeps every limit over ${RUNS} random days`, () => {
    for (let run = 0; run < RUNS; run++) {
      const traffic = randomTraffic();
      const limits = randomLimits(traffic);
      const inventory = randomInventory();
      const now = int(traffic[0].hour - 1, traffic[traffic.length - 1].hour + 2);
      const undoHour = rand() < 0.2 ? int(traffic[0].hour, traffic[traffic.length - 1].hour) : null;
      const input = { merchantName: "Test", traffic, inventory, limits, now, undoHour, startLevel: int(0, 5) };
      const ctx = JSON.stringify({ run, limits, now, undoHour, traffic: traffic.map((t) => t.expected_visits) });

      const day = runAutopilot(input);

      // Budget, points and hours.
      expect(day.spentCents, ctx).toBeLessThanOrEqual(limits.budgetCents);
      expect(day.spentCents, ctx).toBeGreaterThanOrEqual(0);
      for (const h of Object.keys(day.boosts).map(Number)) {
        expect(h, ctx).toBeGreaterThanOrEqual(limits.open);
        expect(h, ctx).toBeLessThan(limits.close);
        if (undoHour !== null) expect(h, ctx).toBeLessThan(undoHour);
      }
      for (const m of day.messages) {
        for (const n of m.text.match(/(\d+) bonus points/g) ?? []) {
          expect(Number(n.split(" ")[0]), ctx).toBeLessThanOrEqual(limits.maxPoints);
        }
        if (!limits.allowFreeItems) expect(m.text, ctx).not.toMatch(/\bfree\b/i);
      }

      // Every start or raise texts members and the owner. Members get a count, never a list.
      const acts = day.log.filter((l) => l.kind === "start" || l.kind === "raise").length;
      expect(day.messages.filter((m) => m.audience === "members").length, ctx).toBe(acts);
      for (const m of day.messages) expect(Number.isInteger(m.recipients), ctx).toBe(true);

      // The log is in time order and stays inside the day.
      const hours = day.log.map((l) => l.hour);
      expect(hours, ctx).toEqual([...hours].sort((a, b) => a - b));
      expect(day.log.every((l) => l.hour <= now), ctx).toBe(true);

      // Starts and stops pair up: never two boosts at once.
      let running = false;
      for (const l of day.log) {
        if (l.kind === "start") {
          expect(running, ctx).toBe(false);
          running = true;
        }
        if (l.kind === "stop") {
          expect(running, ctx).toBe(true);
          running = false;
        }
      }
      expect(running, ctx).toBe(day.active !== null);

      // No text is empty or broken.
      for (const t of [...day.log.map((l) => l.text), ...day.messages.map((m) => m.text)]) {
        expect(t, ctx).not.toMatch(/undefined|NaN|Infinity|\$-/);
        expect(t.trim().length, ctx).toBeGreaterThan(0);
      }

      // Same input, same day.
      expect(runAutopilot(input)).toEqual(day);
    }
  });

  it(`the agent and live data never break over ${RUNS} random days`, () => {
    for (let run = 0; run < RUNS; run++) {
      const traffic = randomTraffic();
      const inventory = randomInventory();
      const now = int(traffic[0].hour - 1, traffic[traffic.length - 1].hour + 2);
      const day = runAutopilot({ merchantName: "Test", traffic, inventory, limits: randomLimits(traffic), now });
      const report = runAgent({ merchantId: "p1", traffic, now, inventory, rules: [], boosts: day.boosts });
      const text = JSON.stringify(report);
      expect(text, `run ${run}`).not.toMatch(/undefined|NaN|Infinity|null visits/);
      for (const s of stockLevels(inventory, traffic, now, day.boosts)) expect(s.onHand).toBeGreaterThanOrEqual(0);
      for (const t of ticketsBefore(traffic, now, 8, day.boosts)) expect(t.total_cents).toBeGreaterThan(0);
    }
  });

  it("is fast enough to run on every slider move", () => {
    const start = performance.now();
    for (let i = 0; i < 1000; i++) {
      runAutopilot({ merchantName: "Test", traffic: fakeMerchantData.traffic, inventory: fakeInventory, limits: DEFAULT_LIMITS, now: 22 });
    }
    const perRun = (performance.now() - start) / 1000;
    // One slider move replays the day once. Under 2 ms keeps the slider smooth.
    expect(perRun).toBeLessThan(2);
  });
});
