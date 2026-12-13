import { describe, expect, it } from "vitest";
import { fixtureSnapshots } from "./fixtures";
import { sectionFor, selectTools } from "./select-tools";
import type { McpTool } from "./types";

describe("sectionFor", () => {
  it.each([
    ["get_points_balance", "points"],
    ["get_bilt_cash_balance", "points"],
    ["get_transfer_partners", "points"],
    ["get_card_transactions", "card"],
    ["get_card_payment_status", "card"],
    ["get_current_balance", "other"],
    ["get_rent_payment_history", "housing"],
    ["get_mortgage", "housing"],
    ["dining_reservation", "dining"],
    ["get_fitness_class_bookings", "fitness"],
    ["get_flight_status", "travel"],
    ["get_trips", "travel"],
    ["rent_day_offers", "offers"],
    ["get_cardholder_benefits", "offers"],
    ["whoami", "other"],
  ])("%s is %s", (name, section) => {
    expect(sectionFor(name)).toBe(section);
  });

  it("uses the description when the name gives no match", () => {
    expect(sectionFor("get_history", "Lists your past restaurant reservations")).toBe("dining");
  });
});

describe("selectTools", () => {
  const t = (name: string, required?: string[]): McpTool => ({ name, inputSchema: { required } });

  it("drops write tools, tools with required inputs and lookups", () => {
    const picked = selectTools([
      t("make_reservation"),
      t("freeze_bilt_card"),
      t("get_trip_details", ["trip_id"]),
      t("search_restaurants"),
      t("get_fitness_availability"),
      t("flight_lookup"),
      t("get_offers", []),
      t("get_points_balance"),
    ]).map((p) => p.tool.name);
    expect(picked).toEqual(["get_points_balance", "get_offers"]);
  });

  it("orders by section, prefers overview names and caps at max", () => {
    const tools = [t("get_offers"), t("card_info"), t("get_card_transactions"), t("get_points_balance"), t("get_trips")];
    expect(selectTools(tools).map((p) => p.tool.name)).toEqual([
      "get_points_balance",
      "get_card_transactions",
      "card_info",
      "get_trips",
      "get_offers",
    ]);
    expect(selectTools(tools, 2)).toHaveLength(2);
    const many = Array.from({ length: 30 }, (_, i) => t(`get_points_list_${i}`));
    expect(selectTools(many)).toHaveLength(20);
  });
});

describe("fixtureSnapshots", () => {
  it("covers the 7 data sections with fresh, ok snapshots", () => {
    const now = new Date("2026-12-12T15:00:00Z");
    const snaps = fixtureSnapshots(now);
    expect(new Set(snaps.map((s) => s.section))).toEqual(
      new Set(["points", "card", "housing", "dining", "fitness", "travel", "offers"]),
    );
    expect(snaps.every((s) => s.ok && s.error === null && s.fetched_at === now.toISOString())).toBe(true);
    const tx = snaps.find((s) => s.tool === "get_card_transactions")?.data as unknown[];
    expect(tx).toHaveLength(12);
    // Fixture tool names land in their own section when classified.
    for (const s of snaps) expect(sectionFor(s.tool)).toBe(s.section);
  });
});
