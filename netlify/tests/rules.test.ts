import { describe, expect, it } from "vitest";
import type { RulesResponse } from "../../lib/contract";
import rules from "../functions/rules";

const good = {
  merchant_id: "p1",
  target_group: "lapsed_regular",
  offer_type: "free_item",
  offer_value: "Free dessert",
  offer_cost_cents: 250,
  hours: { open: "14:00", close: "17:00" },
  daily_limit: 20,
};

const post = (body: unknown) =>
  rules(new Request("http://localhost/api/rules", { method: "POST", body: JSON.stringify(body) }));

describe("rules function", () => {
  it("returns the saved rule with an ID and status", async () => {
    const res = await post(good);
    expect(res.status).toBe(201);
    const { rule } = (await res.json()) as RulesResponse;
    expect(rule).toMatchObject({ ...good, status: "active" });
    expect(rule.id).toMatch(/^r-/);
    expect(Number.isNaN(Date.parse(rule.created_at))).toBe(false);
  });

  it.each([
    ["negative daily limit", { ...good, daily_limit: -1 }],
    ["fractional daily limit", { ...good, daily_limit: 1.5 }],
    ["negative cost", { ...good, offer_cost_cents: -5 }],
    ["unknown group", { ...good, target_group: "everyone" }],
    ["unknown offer type", { ...good, offer_type: "cash" }],
    ["empty offer value", { ...good, offer_value: "  " }],
    ["missing merchant", { ...good, merchant_id: "" }],
    ["hours end before they start", { ...good, hours: { open: "17:00", close: "14:00" } }],
    ["hours equal", { ...good, hours: { open: "14:00", close: "14:00" } }],
    ["bad clock time", { ...good, hours: { open: "2pm", close: "17:00" } }],
    ["missing hours", { ...good, hours: undefined }],
    ["not an object", "hello"],
  ])("rejects %s with 400 and a reason", async (_name, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error.length).toBeGreaterThan(0);
  });

  it("rejects a body that is not JSON", async () => {
    const res = await rules(new Request("http://localhost/api/rules", { method: "POST", body: "{bad" }));
    expect(res.status).toBe(400);
  });

  it("rejects GET", async () => {
    expect((await rules(new Request("http://localhost/api/rules"))).status).toBe(405);
  });
});
