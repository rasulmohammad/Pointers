import { describe, expect, it } from "vitest";
import { fakeSuggestionsResponse } from "../../lib/fakes";
import { clockLabel, offerText } from "./labels";
import type { OfferRule } from "../../lib/contract";
import { draftFromSuggestion, draftToRequest, isAlreadyActive, type RuleDraft } from "./rule-draft";
import { longestSlowWindow, slowHours } from "./traffic";

const t = (pairs: [number, number][]) => pairs.map(([hour, expected_visits]) => ({ hour, expected_visits }));

describe("slow hours", () => {
  it("marks hours under half of the peak", () => {
    expect([...slowHours(t([[11, 10], [12, 40], [13, 19], [14, 20]]))]).toEqual([11, 13]);
  });

  it("finds the longest slow run", () => {
    const traffic = t([[11, 5], [12, 40], [13, 10], [14, 10], [15, 10], [16, 40]]);
    expect(longestSlowWindow(traffic)).toEqual({ open: "13:00", close: "16:00" });
  });

  it("returns null when nothing is slow", () => {
    expect(longestSlowWindow(t([[11, 40], [12, 40]]))).toBeNull();
  });

  it("caps a run that ends at midnight", () => {
    expect(longestSlowWindow(t([[22, 40], [23, 2]]))).toEqual({ open: "23:00", close: "23:59" });
  });
});

describe("labels", () => {
  it("formats clock times", () => {
    expect(clockLabel("14:00")).toBe("2pm");
    expect(clockLabel("09:30")).toBe("9:30am");
    expect(clockLabel("00:00")).toBe("12am");
    expect(clockLabel("12:00")).toBe("12pm");
  });

  it("formats offers", () => {
    expect(offerText("bonus_points", "500")).toBe("500 bonus points");
    expect(offerText("discount", "10")).toBe("10% off");
    expect(offerText("free_item", "Free dessert")).toBe("Free dessert");
  });
});

describe("rule draft", () => {
  const suggestion = fakeSuggestionsResponse.suggestions[0];
  const ok: RuleDraft = { ...draftFromSuggestion(suggestion, { open: "14:00", close: "18:00" }), cost_usd: "$2.50" };

  it("prefills from the suggestion and the slow window", () => {
    const d = draftFromSuggestion(suggestion, { open: "14:00", close: "18:00" });
    expect(d).toMatchObject({ target_group: "lapsed_regular", offer_value: "Free dessert", open: "14:00", close: "18:00", daily_limit: "20" });
  });

  it("builds a valid POST /rules body", () => {
    expect(draftToRequest("p1", ok)).toEqual({
      ok: true,
      rule: {
        merchant_id: "p1",
        target_group: "lapsed_regular",
        offer_type: "free_item",
        offer_value: "Free dessert",
        offer_cost_cents: 250,
        hours: { open: "14:00", close: "18:00" },
        daily_limit: 20,
      },
    });
  });

  it.each<[Partial<RuleDraft>, keyof RuleDraft]>([
    [{ cost_usd: "" }, "cost_usd"],
    [{ cost_usd: "2.555" }, "cost_usd"],
    [{ offer_value: " " }, "offer_value"],
    [{ offer_type: "bonus_points", offer_value: "lots" }, "offer_value"],
    [{ offer_type: "discount", offer_value: "150" }, "offer_value"],
    [{ open: "18:00", close: "14:00" }, "close"],
    [{ daily_limit: "0" }, "daily_limit"],
    [{ daily_limit: "2.5" }, "daily_limit"],
  ])("rejects %o on %s", (change, field) => {
    const check = draftToRequest("p1", { ...ok, ...change });
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.field).toBe(field);
  });
});

describe("isAlreadyActive", () => {
  const [dessert] = fakeSuggestionsResponse.suggestions;
  const rule = (patch: Partial<OfferRule>): OfferRule => ({
    id: "r",
    merchant_id: "p1",
    target_group: dessert.target_group,
    offer_type: dessert.offer_type,
    offer_value: dessert.offer_value,
    offer_cost_cents: 250,
    hours: { open: "14:00", close: "17:00" },
    daily_limit: 20,
    status: "active",
    created_at: "2026-12-12T00:00:00Z",
    ...patch,
  });

  it("is true for the same group, type and value in an active rule", () => {
    expect(isAlreadyActive(dessert, [rule({ offer_value: ` ${dessert.offer_value.toUpperCase()} ` })])).toBe(true);
  });
  it("is false for another group, another value or a rule that is not active", () => {
    expect(isAlreadyActive(dessert, [rule({ target_group: "new_neighbor" })])).toBe(false);
    expect(isAlreadyActive(dessert, [rule({ offer_value: "Free coffee" })])).toBe(false);
    expect(isAlreadyActive(dessert, [rule({ status: "paused" })])).toBe(false);
  });
});
