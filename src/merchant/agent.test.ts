import { describe, expect, it } from "vitest";
import type { OfferRule } from "../../lib/contract";
import { runAgent, slowWindow } from "./agent";
import { fakeMerchantData } from "./data";
import { fakeInventory, salesSnapshot, stockLevels, ticketsBefore } from "./live-data";

const base = {
  merchantId: fakeMerchantData.merchant.id,
  traffic: fakeMerchantData.traffic,
  inventory: fakeInventory,
  rules: [] as OfferRule[],
};

describe("merchant agent", () => {
  it("proposes a stock offer and a points boost in a slow hour", () => {
    const report = runAgent({ ...base, now: 15 });
    const kinds = report.alerts.map((a) => a.kind);
    expect(kinds).toContain("move_stock");
    expect(kinds).toContain("boost_points");
    const move = report.alerts.find((a) => a.kind === "move_stock")!;
    expect(move.proposal?.rule.offer_type).toBe("free_item");
    expect(move.proposal?.rule.hours).toEqual({ open: "15:00", close: "18:00" });
    expect(move.proposal!.expected_return_cents).toBeGreaterThan(move.proposal!.expected_cost_cents);
  });

  it("does not propose a boost again when one is active", () => {
    const first = runAgent({ ...base, now: 15 });
    const rule = first.alerts.find((a) => a.kind === "boost_points")!.proposal!.rule;
    const active: OfferRule = { ...rule, id: "x", status: "active", created_at: "2026-12-12T15:00:00Z" };
    const again = runAgent({ ...base, now: 15, rules: [active] });
    expect(again.alerts.map((a) => a.kind)).not.toContain("boost_points");
  });

  it("suggests a pause when busy and an offer is running", () => {
    const rule: OfferRule = {
      ...fakeMerchantData.rules[1],
      hours: { open: "11:00", close: "22:00" },
      status: "active",
    };
    const report = runAgent({ ...base, now: 19, rules: [rule] });
    const pause = report.alerts.find((a) => a.kind === "pause_busy");
    expect(pause?.pause_rule_ids).toEqual([rule.id]);
    expect(report.alerts.map((a) => a.kind)).not.toContain("boost_points");
  });

  it("is quiet before opening and after close", () => {
    expect(runAgent({ ...base, now: 9 }).alerts).toEqual([]);
    expect(runAgent({ ...base, now: 23 }).alerts).toEqual([]);
  });

  it("every proposal is a valid rule for this merchant", () => {
    for (let now = 11; now < 23; now++) {
      for (const a of runAgent({ ...base, now }).alerts) {
        if (a.proposal) expect(a.proposal.rule.merchant_id).toBe(base.merchantId);
      }
    }
  });
});

describe("live data", () => {
  it("slow window runs to the end of the slow stretch", () => {
    expect(slowWindow(base.traffic, 15)).toEqual({ open: 15, close: 18 });
    expect(slowWindow(base.traffic, 22)).toEqual({ open: 22, close: 23 });
  });

  it("counts only finished hours in sales", () => {
    const s = salesSnapshot(base.traffic, 11);
    expect(s.visitsSoFar).toBe(0);
    expect(salesSnapshot(base.traffic, 15).visitsSoFar).toBeLessThan(salesSnapshot(base.traffic, 15).usualVisitsSoFar);
  });

  it("stock never goes below zero", () => {
    for (const s of stockLevels(fakeInventory, base.traffic, 23)) expect(s.onHand).toBeGreaterThanOrEqual(0);
  });

  it("the ticket feed is the same on each load, newest first", () => {
    const a = ticketsBefore(base.traffic, 15);
    expect(a).toEqual(ticketsBefore(base.traffic, 15));
    expect(a[0].minute).toBeGreaterThanOrEqual(a[a.length - 1].minute);
  });
});
