import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TABLE_FIELDS } from "./contract";
import {
  fakeCards,
  fakeMembers,
  fakeOffers,
  fakePartners,
  fakePlaces,
  fakeRules,
  fakeSpecials,
  fakeSuggestionsResponse,
  fakeVisits,
} from "./fakes";

const sorted = (xs: readonly string[]) => [...xs].sort();

// TABLE_FIELDS only checks that each name exists on the type.
// These checks catch a field that is in the type but missing from the list.
describe("TABLE_FIELDS lists every field of each record", () => {
  const cases: [keyof typeof TABLE_FIELDS, object][] = [
    ["place", fakePlaces[0]],
    ["partner", fakePartners[0]],
    ["card", fakeCards[0]],
    ["member", fakeMembers[0]],
    ["visit", fakeVisits[0]],
    ["offer_rule", fakeRules[0]],
    ["offer", fakeOffers[0]],
    ["special", fakeSpecials[0]],
  ];
  it.each(cases)("%s", (table, record) => {
    expect(sorted(Object.keys(record))).toEqual(sorted(TABLE_FIELDS[table]));
  });
});

/** Reads column names for each `create table` block in schema.sql. */
function parseTables(text: string): Record<string, string[]> {
  const tables: Record<string, string[]> = {};
  const re = /create table if not exists (\w+) \(([\s\S]*?)\n\);/g;
  for (const m of text.matchAll(re)) {
    tables[m[1]] = m[2]
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => /^\w+ \w/.test(line))
      .map((line) => line.split(" ")[0]);
  }
  return tables;
}

describe("0001_init.sql matches the contract", () => {
  const sql = readFileSync(new URL("../netlify/database/migrations/0001_init.sql", import.meta.url), "utf8");
  const tables = parseTables(sql);

  it("has the same tables", () => {
    expect(Object.keys(tables).sort()).toEqual(Object.keys(TABLE_FIELDS).sort());
  });

  it.each(Object.entries(TABLE_FIELDS))("%s has the same columns", (table, fields) => {
    expect(sorted(tables[table] ?? [])).toEqual(sorted(fields));
  });
});

describe("fakes", () => {
  it("are all flagged as simulated", () => {
    for (const r of [...fakeMembers, ...fakeVisits, ...fakeOffers]) expect(r.simulated).toBe(true);
  });

  it("point to records that exist", () => {
    const placeIds = new Set(fakePlaces.map((p) => p.id));
    const memberIds = new Set(fakeMembers.map((m) => m.id));
    const cardIds = new Set(fakeCards.map((c) => c.id));
    for (const p of fakePartners) expect(placeIds).toContain(p.place_id);
    for (const v of fakeVisits) {
      expect(placeIds).toContain(v.place_id);
      expect(memberIds).toContain(v.member_id);
    }
    for (const m of fakeMembers) for (const c of m.linked_card_ids) expect(cardIds).toContain(c);
  });

  it("suggestions hold no member ID", () => {
    expect(JSON.stringify(fakeSuggestionsResponse)).not.toMatch(/member_id/);
  });
});
