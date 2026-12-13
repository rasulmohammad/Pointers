import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Member, Place, Visit } from "../contract";
import { memberGroups } from "./groups";

// The member app sends member_id "m1" (src/member/useNudges.ts). Migration 0006 adds it.
const sql = readFileSync(new URL("../../netlify/database/migrations/0006_demo_member.sql", import.meta.url), "utf8");
const places = JSON.parse(readFileSync(new URL("../../data/places.json", import.meta.url), "utf8")) as Place[];
const NOW = new Date("2026-12-13T19:00:00Z");

const memberRow = /\('m1', ([\d.-]+), ([\d.-]+), '\{\}', (true|false), (null|'[^']*'), (true|false)\)/.exec(sql);
const member: Member | null = memberRow && {
  id: "m1",
  home_lat: Number(memberRow[1]),
  home_lng: Number(memberRow[2]),
  linked_card_ids: [],
  opted_in_texts: memberRow[3] === "true",
  phone: memberRow[4] === "null" ? null : memberRow[4]!,
  simulated: memberRow[5] === "true",
};
const visits: Visit[] = [...sql.matchAll(/\('(demo-v\d+)', 'm1', '([^']+)', '([^']+)', (\d+), true\)/g)].map((m) => ({
  id: m[1]!,
  member_id: "m1",
  place_id: m[2]!,
  timestamp: m[3]!,
  amount_cents: Number(m[4]),
  simulated: true,
}));
const noStats = { avgCheckCents: 0, slowHours: [] };

describe("demo member m1 (migration 0006)", () => {
  it("is simulated, has no phone and no text opt-in", () => {
    expect(member).toMatchObject({ simulated: true, phone: null, opted_in_texts: false });
  });
  it("has visits only at real places", () => {
    const ids = new Set(places.map((p) => p.id));
    expect(visits.length).toBeGreaterThan(0);
    expect(visits.every((v) => ids.has(v.place_id))).toBe(true);
  });
  it("is a lapsed regular near a milestone at 3 demo anchor places", () => {
    for (const id of ["nyc-40364439", "nyc-41471053", "nyc-50136479"]) {
      const place = places.find((p) => p.id === id)!;
      const groups = memberGroups({ member: member!, visits, place, stats: noStats, now: NOW });
      expect(groups).toContain("lapsed_regular");
      expect(groups).toContain("near_milestone");
    }
  });
  it("can be a slow-hour regular at a place with a recent visit", () => {
    const place = places.find((p) => p.id === "nyc-50067953")!;
    const groups = memberGroups({ member: member!, visits, place, stats: { avgCheckCents: 0, slowHours: [15] }, now: NOW });
    expect(groups).toContain("nearby_slow_hour");
  });
});
