// Merchant screens must never show a member's name, address, phone or location.
// This test scans every value the merchant console gets, and the shape of every rule it saves.

import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fakeMembers, fakeVisits } from "../../lib/fakes";
import { runAgent } from "./agent";
import { fakeMerchantData } from "./data";
import { fakeInventory, ticketsBefore } from "./live-data";
import { draftFromSuggestion, draftToRequest } from "./rule-draft";

const PERSONAL_KEYS = [
  "member_id",
  "member",
  "members",
  "name_of_member",
  "first_name",
  "last_name",
  "phone",
  "email",
  "address",
  "home_lat",
  "home_lng",
  "lat",
  "lng",
  "location",
  "route",
  "linked_card_ids",
];

function keysDeep(value: unknown, path = "$"): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => keysDeep(v, `${path}[${i}]`));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => [`${path}.${k}`, ...keysDeep(v, `${path}.${k}`)]);
  }
  return [];
}

describe("merchant privacy", () => {
  it("merchant data has no personal fields", () => {
    const bad = keysDeep(fakeMerchantData).filter((p) => PERSONAL_KEYS.includes(p.split(".").pop()!));
    expect(bad).toEqual([]);
  });

  it("live data and agent alerts have no personal fields", () => {
    const live: unknown[] = [fakeInventory, ticketsBefore(fakeMerchantData.traffic, 20, 50)];
    for (let now = 11; now < 23; now++) {
      live.push(runAgent({ merchantId: fakeMerchantData.merchant.id, traffic: fakeMerchantData.traffic, now, inventory: fakeInventory, rules: [] }));
    }
    const bad = keysDeep(live).filter((p) => PERSONAL_KEYS.includes(p.split(".").pop()!));
    expect(bad).toEqual([]);
  });

  it("merchant data never names a member ID", () => {
    const text = JSON.stringify(fakeMerchantData);
    const ids = [...fakeMembers.map((m) => m.id), ...fakeVisits.map((v) => v.member_id)];
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(text).not.toMatch(new RegExp(`"${id}"`));
  });

  it("a saved rule has only rule fields", () => {
    const draft = { ...draftFromSuggestion(fakeMerchantData.suggestions[0], null), cost_usd: "2.50" };
    const check = draftToRequest(fakeMerchantData.merchant.id, draft);
    expect(check.ok).toBe(true);
    if (check.ok) {
      expect(Object.keys(check.rule).sort()).toEqual(
        ["daily_limit", "hours", "merchant_id", "offer_cost_cents", "offer_type", "offer_value", "target_group"],
      );
    }
  });

  it("merchant source files do not read member records", () => {
    const dir = fileURLToPath(new URL(".", import.meta.url));
    const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"));
    for (const f of files) {
      const src = readFileSync(`${dir}/${f}`, "utf8");
      expect(src, f).not.toMatch(/fakeMembers|fakeVisits|fakeOffers|\bMember\b|\bVisit\b/);
    }
  });
});
