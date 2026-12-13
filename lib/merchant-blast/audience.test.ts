import { describe, expect, it } from "vitest";
import type { Member, Visit } from "../contract";
import { pastCustomers } from "./audience";

const NOW = new Date("2026-12-13T20:00:00Z");
const PLACE = "nyc-50102230";
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();

const member = (id: string, phone: string | null, opted = true): Member => ({
  id,
  home_lat: 0,
  home_lng: 0,
  linked_card_ids: [],
  opted_in_texts: opted,
  phone,
  simulated: false,
});
let n = 0;
const visit = (member_id: string, ago: number, place_id = PLACE): Visit => ({
  id: `v${++n}`,
  member_id,
  place_id,
  timestamp: daysAgo(ago),
  amount_cents: 6000,
  simulated: true,
});

describe("pastCustomers", () => {
  const members = [
    member("a", "(212) 555-0100"),
    member("b", "+12125550101"),
    member("c", "+12125550102", false),
    member("d", null),
    member("e", "+12125550104"),
    member("f", "not a phone"),
  ];

  it("keeps members who visited this place in the last 7 days, opted in, with a phone", () => {
    const visits = [
      visit("a", 1),
      visit("a", 2),
      visit("b", 6.9),
      visit("c", 1),
      visit("d", 1),
      visit("e", 8),
      visit("e", 1, "other-place"),
      visit("f", 1),
      visit("ghost", 1),
    ];
    const out = pastCustomers(visits, members, PLACE, NOW);
    expect(out).toEqual([
      { member_id: "a", phone: "+12125550100", simulated: false },
      { member_id: "b", phone: "+12125550101", simulated: false },
    ]);
  });

  it("ignores visits in the future", () => {
    expect(pastCustomers([visit("a", -1)], members, PLACE, NOW)).toEqual([]);
  });

  it("gives one entry for each phone", () => {
    const twins = [member("x", "+12125550100"), member("y", "212-555-0100")];
    expect(pastCustomers([visit("x", 1), visit("y", 2)], twins, PLACE, NOW)).toHaveLength(1);
  });
});
