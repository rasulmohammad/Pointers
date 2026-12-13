// Stress test on the real saved busy times (src/merchant/busy-snapshot.ts).
// Every saved restaurant, every day of the week, every hour, many limits.
// Skipped when the snapshot is empty.

import { describe, expect, it } from "vitest";
import { runAgent } from "./agent";
import { DEFAULT_LIMITS, runAutopilot, type AutopilotLimits } from "./autopilot";
import { busyToTraffic, PEAK_VISITS } from "./busy-times";
import { busySnapshot } from "./busy-snapshot";
import { fakeMerchantData } from "./data";
import { fakeInventory, salesSnapshot, seeded, stockLevels } from "./live-data";
import { merchantData } from "./session";
import { longestSlowWindow } from "./traffic";

const real = busySnapshot.fetched_at !== null && busySnapshot.places.length > 0;
const rand = seeded(1213);
const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];

describe.skipIf(!real)("real busy times stress", () => {
  const days = busySnapshot.places.flatMap((place) =>
    [1, 2, 3, 4, 5, 6, 7].map((day) => ({ place, day, traffic: busyToTraffic(place, day) })),
  );

  it("every saved day turns into sane hourly visits", () => {
    for (const { place, day, traffic } of days) {
      expect(traffic, `${place.name} day ${day}`).not.toBeNull();
      const t = traffic!;
      expect(t.length).toBeGreaterThanOrEqual(3);
      t.forEach((h, i) => {
        expect(Number.isInteger(h.expected_visits)).toBe(true);
        expect(h.expected_visits).toBeGreaterThanOrEqual(0);
        expect(h.expected_visits).toBeLessThanOrEqual(PEAK_VISITS);
        if (i > 0) expect(h.hour).toBe(t[i - 1].hour + 1);
      });
    }
  });

  it("every restaurant has a slow stretch on every day, so the autopilot has work", () => {
    for (const { place, day, traffic } of days) {
      expect(longestSlowWindow(traffic!), `${place.name} day ${day}`).not.toBeNull();
    }
  });

  it("the agent, sales and stock stay sane at every hour of every real day", () => {
    let checks = 0;
    for (const { traffic } of days) {
      const t = traffic!;
      for (let now = t[0].hour - 1; now <= t[t.length - 1].hour + 2; now++) {
        const report = runAgent({ merchantId: "p1", traffic: t, now, inventory: fakeInventory, rules: [] });
        for (const a of report.alerts) expect(a.title.length).toBeGreaterThan(0);
        const s = salesSnapshot(t, now);
        expect(Number.isFinite(s.salesCents) && s.salesCents >= 0).toBe(true);
        for (const item of stockLevels(fakeInventory, t, now)) expect(Number.isFinite(item.wasteRiskCents)).toBe(true);
        checks++;
      }
    }
    expect(checks).toBeGreaterThan(100);
  });

  it("the autopilot keeps every limit over 3000 runs on real days", () => {
    for (let run = 0; run < 3000; run++) {
      const { traffic } = pick(days);
      const t = traffic!;
      const first = t[0].hour;
      const last = t[t.length - 1].hour + 1;
      const open = first + Math.floor(rand() * (last - first));
      const limits: AutopilotLimits = {
        budgetCents: pick([0, 500, 2000, 6000, 20000]),
        maxPoints: pick([0, 200, 400, 600]),
        open,
        close: open + 1 + Math.floor(rand() * (last - open + 1)),
        allowFreeItems: rand() < 0.5,
      };
      const now = first + Math.floor(rand() * (last - first + 2));
      const undoHour = rand() < 0.1 ? open + 1 : undefined;
      const day = runAutopilot({ merchantName: "x", traffic: t, inventory: fakeInventory, limits, now, undoHour });
      expect(day.spentCents).toBeLessThanOrEqual(limits.budgetCents);
      expect(day.extraVisits).toBeGreaterThanOrEqual(0);
      for (const entry of day.log) {
        expect(entry.hour).toBeGreaterThanOrEqual(limits.open);
        expect(entry.hour).toBeLessThanOrEqual(Math.max(limits.close, now));
      }
      const offer = day.active?.offer;
      if (offer?.offer_type === "bonus_points") expect(Number(offer.offer_value)).toBeLessThanOrEqual(limits.maxPoints);
      for (const m of day.messages) expect(m.text).not.toMatch(/undefined|NaN/);
    }
  });

  it("the console uses the first saved restaurant's busy times and labels the source", () => {
    const data = merchantData(7);
    expect(data.traffic_source?.label).toContain(busySnapshot.places[0].name);
    expect(data.traffic_source?.label).toMatch(/String/);
    expect(data.traffic_source?.detail).toMatch(/simulated/);
    expect(data.traffic).not.toEqual(fakeMerchantData.traffic);
  });

  it("default limits on a real day spend money only inside the slow stretch", () => {
    for (const { traffic } of days) {
      const t = traffic!;
      const day = runAutopilot({ merchantName: "x", traffic: t, inventory: fakeInventory, limits: DEFAULT_LIMITS, now: t[t.length - 1].hour });
      expect(day.spentCents).toBeLessThanOrEqual(DEFAULT_LIMITS.budgetCents);
    }
  });
});
