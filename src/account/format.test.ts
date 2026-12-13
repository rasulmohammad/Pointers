import { describe, expect, it } from "vitest";
import { describe as describeData, formatDate, formatValue, syncedLabel, toLabel } from "./format";

describe("toLabel", () => {
  it("drops the verb and makes a sentence", () => {
    expect(toLabel("get_card_transactions")).toBe("Card transactions");
    expect(toLabel("list_dining_reservations")).toBe("Dining reservations");
    expect(toLabel("points_balance")).toBe("Points balance");
    expect(toLabel("getRentStatus")).toBe("Rent status");
  });

  it("never returns an empty label", () => {
    expect(toLabel("")).toBe("Unknown");
    expect(toLabel("get")).toBe("Get");
  });
});

describe("formatValue", () => {
  it("shows cents keys as dollars", () => {
    expect(formatValue("amount_cents", 1234)).toBe("$12.34");
    expect(formatValue("total_cents", -500)).toBe("-$5.00");
  });

  it("shows amount-like numbers as dollars, other numbers plain", () => {
    expect(formatValue("balance", 1200.5)).toBe("$1,200.50");
    expect(formatValue("points", 12500)).toBe("12,500");
    expect(formatValue("value", 3)).toBe("3");
  });

  it("shows dates, booleans and null in plain words", () => {
    expect(formatValue("posted_at", "2026-12-12")).toBe("Dec 12, 2026");
    expect(formatValue("enrolled", true)).toBe("Yes");
    expect(formatValue("nickname", null)).toBe("None");
  });
});

describe("formatDate", () => {
  it("formats date-only and full ISO strings", () => {
    expect(formatDate("2026-12-12")).toBe("Dec 12, 2026");
    expect(formatDate("2026-12-12T15:00:00Z")).toBe("Dec 12, 2026");
  });

  it("returns null for text that is not a date", () => {
    expect(formatDate("Joe's Pizza")).toBeNull();
  });
});

describe("syncedLabel", () => {
  const now = Date.parse("2026-12-12T15:00:00Z");
  it("says how long ago", () => {
    expect(syncedLabel(null, now)).toBe("Not synced yet");
    expect(syncedLabel("2026-12-12T14:59:40Z", now)).toBe("Synced just now");
    expect(syncedLabel("2026-12-12T14:55:00Z", now)).toBe("Synced 5 min ago");
    expect(syncedLabel("2026-12-12T12:00:00Z", now)).toBe("Synced 3 h ago");
    expect(syncedLabel("2026-12-01T12:00:00Z", now)).toBe("Synced Dec 1, 2026");
    expect(syncedLabel("garbage", now)).toBe("Not synced yet");
  });
});

describe("describe", () => {
  const txns = Array.from({ length: 30 }, (_, i) => ({
    id: `t${i}`,
    merchant_name: `Shop ${i}`,
    amount_cents: 1000 + i,
    posted_at: "2026-12-10",
    category: "Dining",
    meta: { mcc: 5812 },
  }));

  it("renders an array of objects as rows with up to 4 columns", () => {
    const m = describeData(txns);
    if (m.kind !== "table") throw new Error(m.kind);
    expect(m.total).toBe(30);
    expect(m.rows).toHaveLength(25);
    expect(m.more).toBe(5);
    expect(m.columns.map((c) => c.role)).toEqual(["title", "amount", "date", "extra"]);
    expect(m.columns.map((c) => c.key)).toEqual(["merchant_name", "amount_cents", "posted_at", "category"]);
    expect(m.rows[0].map((c) => c.value)).toEqual(["Shop 0", "$10.00", "Dec 10, 2026", "Dining"]);
  });

  it("finds the main array inside a wrapper object and keeps sibling fields", () => {
    const m = describeData({ balance_cents: 4200, due_date: "2027-01-05", transactions: txns.slice(0, 3) });
    if (m.kind !== "table") throw new Error(m.kind);
    expect(m.total).toBe(3);
    expect(m.more).toBe(0);
    expect(m.extra).toEqual([
      { key: "balance_cents", label: "Balance", value: "$42.00" },
      { key: "due_date", label: "Due date", value: "Jan 5, 2027" },
    ]);
  });

  it("renders a plain object as fields, with nested objects apart", () => {
    const m = describeData({ points: 12500, tier: "Gold", address: { city: "New York" }, tags: ["a"] });
    if (m.kind !== "fields") throw new Error(m.kind);
    expect(m.fields).toEqual([
      { key: "points", label: "Points", value: "12,500" },
      { key: "tier", label: "Tier", value: "Gold" },
    ]);
    expect(m.nested.map((n) => n.label)).toEqual(["Address", "Tags"]);
  });

  it("renders strings as text and empty data as empty", () => {
    expect(describeData("Rent is paid.")).toEqual({ kind: "text", text: "Rent is paid." });
    expect(describeData(null).kind).toBe("empty");
    expect(describeData(undefined).kind).toBe("empty");
    expect(describeData([]).kind).toBe("empty");
    expect(describeData({}).kind).toBe("empty");
    expect(describeData("  ").kind).toBe("empty");
  });

  it("renders a list of scalars as a list", () => {
    expect(describeData(["Gym", "Spa"])).toEqual({ kind: "list", items: ["Gym", "Spa"], more: 0 });
  });

  it("never throws on odd input", () => {
    const odd: unknown[] = [42, true, [1, { a: 1 }], [{}], [{ a: { b: 1 } }], { items: [] }, Symbol("x"), () => 1];
    for (const v of odd) expect(() => describeData(v)).not.toThrow();
  });
});

describe("describe with several arrays", () => {
  it("shows the only array that has rows, next to empty ones", () => {
    const m = describeData({ settled: [{ merchant: "Demo Cafe", amount: 12.5 }], pending: [], truncated: true });
    expect(m.kind).toBe("table");
  });
});
