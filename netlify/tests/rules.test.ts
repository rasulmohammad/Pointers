import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RulesResponse } from "../../lib/contract";

// Stub database: records each query and returns what the test sets.
const db = vi.hoisted(() => ({
  calls: [] as { text: string; params: unknown[] }[],
  result: (): unknown => [],
}));
vi.mock("@netlify/database", () => ({
  getDatabase: () => ({
    sql: (strings: TemplateStringsArray, ...params: unknown[]) => {
      db.calls.push({ text: strings.join("?"), params });
      return Promise.resolve().then(() => db.result());
    },
  }),
}));

import rules from "../functions/rules";

const good = {
  merchant_id: "nyc-1",
  target_group: "lapsed_regular",
  offer_type: "free_item",
  offer_value: "Free dessert",
  offer_cost_cents: 250,
  hours: { open: "14:00", close: "17:00" },
  daily_limit: 20,
};

const post = (body: unknown) =>
  rules(new Request("http://localhost/api/rules", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.stubEnv("NETLIFY_DEV", "true");
  db.calls = [];
  db.result = () => [{ ...good, id: "r-1", status: "active", created_at: "2026-12-12T20:00:00Z" }];
});

afterEach(() => vi.unstubAllEnvs());

describe("rules function", () => {
  it("refuses every call on the deployed site and does not touch the database", async () => {
    vi.stubEnv("NETLIFY_DEV", "");
    expect((await post(good)).status).toBe(403);
    expect(db.calls).toHaveLength(0);
  });

  it("inserts the rule and returns the saved row", async () => {
    const res = await post(good);
    expect(res.status).toBe(201);
    const { rule } = (await res.json()) as RulesResponse;
    expect(rule).toMatchObject({ ...good, id: "r-1", status: "active" });

    expect(db.calls).toHaveLength(1);
    expect(db.calls[0].text).toContain("insert into offer_rule");
    expect(db.calls[0].params).toContain("nyc-1");
    expect(db.calls[0].params).toContain(JSON.stringify(good.hours));
    expect(String(db.calls[0].params[0])).toMatch(/^r-/);
  });

  it("returns 400 when the merchant is not a known place", async () => {
    // Shape seen from the real driver: the Postgres error is on `cause`.
    db.result = () => {
      throw Object.assign(new Error("Failed query"), { cause: { code: "23503" } });
    };
    const res = await post(good);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/merchant_id/);
  });

  it("returns 503 on other database errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.result = () => {
      throw new Error("connection refused");
    };
    expect((await post(good)).status).toBe(503);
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
  ])("rejects %s with 400 and does not touch the database", async (_name, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error.length).toBeGreaterThan(0);
    expect(db.calls).toHaveLength(0);
  });

  it("rejects a body that is not JSON", async () => {
    const res = await rules(new Request("http://localhost/api/rules", { method: "POST", body: "{bad" }));
    expect(res.status).toBe(400);
  });

  it("rejects GET", async () => {
    expect((await rules(new Request("http://localhost/api/rules"))).status).toBe(405);
  });
});
