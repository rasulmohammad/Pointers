import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Place } from "../contract";
import { generateWorld, worldToSql } from "./simulate";
import { computeSuggestions } from "./suggestions";

const places = JSON.parse(readFileSync(new URL("../../data/places.json", import.meta.url), "utf8")) as Place[];
const world = generateWorld(places);
const NOW = new Date("2026-12-12T17:00:00Z");

describe("simulated world", () => {
  it("makes 200 members and about 6 months of visits, all flagged simulated", () => {
    expect(world.members).toHaveLength(200);
    expect(world.visits.length).toBeGreaterThan(1500);
    expect(world.members.every((m) => m.simulated && m.phone === null)).toBe(true);
    expect(world.visits.every((v) => v.simulated)).toBe(true);
    const times = world.visits.map((v) => new Date(v.timestamp).getTime());
    expect(Math.max(...times)).toBeLessThanOrEqual(new Date("2026-12-11T23:59:00Z").getTime());
    expect(Math.min(...times)).toBeGreaterThanOrEqual(new Date("2026-06-01T00:00:00Z").getTime());
  });
  it("is the same every run and uses real place IDs", () => {
    expect(generateWorld(places)).toEqual(world);
    const ids = new Set(places.map((p) => p.id));
    expect(world.visits.every((v) => ids.has(v.place_id))).toBe(true);
    expect(new Set(world.visits.map((v) => v.id)).size).toBe(world.visits.length);
  });
  it("gives every demo anchor place at least 2 suggestion groups", () => {
    const byId = new Map(places.map((p) => [p.id, p]));
    for (const id of world.anchorIds) {
      const s = computeSuggestions({ place: byId.get(id)!, members: world.members, visits: world.visits, now: NOW });
      expect(s.length, id).toBeGreaterThanOrEqual(2);
      expect(s.every((x) => x.group_size >= 5)).toBe(true);
    }
  });
  it("writes SQL that is safe to run twice", () => {
    const sql = worldToSql(world);
    expect(sql).toContain("insert into member");
    expect(sql).toContain("insert into visit");
    expect(sql.match(/on conflict \(id\) do nothing;/g)!.length).toBeGreaterThan(2);
  });
});
