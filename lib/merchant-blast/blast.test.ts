import { describe, expect, it } from "vitest";
import type { Member, Partner, Place, Visit } from "../contract";
import type { Deps } from "../brain/handlers";
import { MockSender } from "../brain/photon";
import { MemoryRepo } from "../brain/repo";
import { BLAST_CAP, handleBlast } from "./blast";

// 3 PM in New York on Dec 13, 2026.
const NOW = new Date("2026-12-13T20:00:00Z");
const RH_ID = "nyc-50102230";

const place = (id: string, name: string): Place => ({
  id,
  name,
  address: "55 GANSEVOORT STREET, New York, NY 10014",
  lat: 40.7394,
  lng: -74.007,
  cuisine: null,
  hours: null,
  health_grade: "A",
  source: "test",
});
const partner: Partner = {
  place_id: RH_ID,
  bilt_points_rate: 2,
  perk: null,
  perk_value_cents: 0,
  accepts_bilt_cash: false,
  confirmed: true,
  source_url: null,
};
// Obviously fake numbers: +1 212 555 01xx.
const fakePhone = (i: number) => `+1212555${String(100 + i).padStart(4, "0")}`;
const member = (i: number): Member => ({
  id: `web_${i}`,
  home_lat: 0,
  home_lng: 0,
  linked_card_ids: [],
  opted_in_texts: true,
  phone: fakePhone(i),
  simulated: false,
});
const visit = (m: Member, i: number): Visit => ({
  id: `seed-rh-${m.id}-${i}`,
  member_id: m.id,
  place_id: RH_ID,
  timestamp: new Date(NOW.getTime() - 86_400_000).toISOString(),
  amount_cents: 6000,
  simulated: true,
});

function setup(count = 3) {
  const members = Array.from({ length: count }, (_, i) => member(i));
  const repo = new MemoryRepo({
    places: [
      place(RH_ID, "THE DINING ROOM / THE CHAMPAGNE & CAVIAR BAR AT RH GUESTHOUSE"),
      place("nyc-50082564", "RH F&B MEATPACKING"),
    ],
    partners: [partner],
    members,
    visits: members.map(visit),
  });
  const sender = new MockSender();
  let id = 0;
  const deps: Deps = { repo, sender, now: () => NOW, newId: (p) => `${p}-${++id}`, env: {} };
  return { repo, sender, deps };
}

const body = {
  merchant_name: "RH Champagne & Caviar Bar",
  offer_type: "bonus_points",
  offer_value: "400",
  offer_cost_cents: 600,
  hours: { open: "15:00", close: "18:00" },
};

describe("handleBlast", () => {
  it("texts every recent customer and saves one text offer for each", async () => {
    const { repo, sender, deps } = setup(3);
    const res = await handleBlast(deps, body);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      merchant: { id: RH_ID, name: expect.stringContaining("Guesthouse") },
      recipients: 3,
      sent: 3,
      failed: 0,
      already_sent_today: false,
    });
    expect(sender.sent).toHaveLength(3);
    expect(sender.sent[0]!.text).toContain("400 bonus points if you come in today from 3 PM to 6 PM. Courtesy of Bilt.");
    expect(sender.sent[0]!.text).toContain("STOP");
    const ruleId = `autopilot_${RH_ID}_2026-12-13`;
    expect(repo.rules.find((r) => r.id === ruleId)).toMatchObject({
      merchant_id: RH_ID,
      target_group: "nearby_slow_hour",
      offer_type: "bonus_points",
      offer_value: "400",
      offer_cost_cents: 600,
      hours: { open: "15:00", close: "18:00" },
    });
    expect(repo.offers.filter((o) => o.rule_id === ruleId && o.channel === "photon_text")).toHaveLength(3);
  });

  it("replies with counts only, never a phone or a member ID", async () => {
    const { deps } = setup(2);
    const text = JSON.stringify((await handleBlast(deps, body)).body);
    expect(text).not.toMatch(/555|web_|member/);
  });

  it("does not text the same members twice on the same day", async () => {
    const { sender, deps } = setup(2);
    await handleBlast(deps, body);
    const again = await handleBlast(deps, body);
    expect(again.body).toMatchObject({ recipients: 2, sent: 0, failed: 0, already_sent_today: true });
    expect(sender.sent).toHaveLength(2);
  });

  it("texts at most 25 members in one New York day", async () => {
    const { sender, deps } = setup(BLAST_CAP + 5);
    const res = await handleBlast(deps, body);
    expect(res.body).toMatchObject({ recipients: BLAST_CAP, sent: BLAST_CAP });
    expect(sender.sent).toHaveLength(BLAST_CAP);
    const rest = await handleBlast(deps, body);
    expect(rest.body).toMatchObject({ recipients: BLAST_CAP, sent: 0, already_sent_today: true });
    expect(sender.sent).toHaveLength(BLAST_CAP);
  });

  it("skips a member when a second call saved the offer first", async () => {
    const { repo, sender, deps } = setup(2);
    const insert = repo.insertOffer.bind(repo);
    repo.insertOffer = async (o) => {
      if (o.member_id === "web_0") throw new Error("duplicate", { cause: { code: "23505" } });
      return insert(o);
    };
    const res = await handleBlast(deps, body);
    expect(res.body).toMatchObject({ sent: 1, failed: 0 });
    expect(sender.sent).toHaveLength(1);
  });

  it("stops on any other database error", async () => {
    const { repo, deps } = setup(1);
    repo.insertOffer = async () => {
      throw new Error("connection lost");
    };
    await expect(handleBlast(deps, body)).rejects.toThrow("connection lost");
  });

  it("refuses hours that already ended today in New York", async () => {
    const { deps } = setup(1);
    // NOW is 3 PM in New York.
    const res = await handleBlast(deps, { ...body, hours: { open: "11:00", close: "15:00" } });
    expect(res.status).toBe(400);
  });

  it("keeps the offer in the app when a text fails", async () => {
    const { repo, sender, deps } = setup(2);
    sender.failWith = new Error("photon down");
    const res = await handleBlast(deps, body);
    expect(res.body).toMatchObject({ sent: 0, failed: 2 });
    expect(repo.offers.every((o) => o.channel === "in_app")).toBe(true);
  });

  it("gives 0 recipients when the merchant has no recent customers", async () => {
    const { repo, deps } = setup(2);
    repo.visits = [];
    const res = await handleBlast(deps, body);
    expect(res.body).toMatchObject({ ok: true, recipients: 0, sent: 0, already_sent_today: false });
  });

  it("gives 404 for a name with no clear match", async () => {
    const { deps } = setup(1);
    expect(await handleBlast(deps, { ...body, merchant_name: "RH" })).toEqual({
      status: 404,
      body: { error: "no clear match for merchant name" },
    });
  });

  it("checks the body", async () => {
    const { deps, sender } = setup(1);
    const bad = [
      null,
      { ...body, merchant_name: "" },
      { ...body, offer_type: "cash" },
      { ...body, offer_value: "" },
      { ...body, offer_cost_cents: -1 },
      { ...body, offer_cost_cents: 1.5 },
      { ...body, hours: { open: "3 PM", close: "18:00" } },
      { ...body, hours: { open: "18:00", close: "15:00" } },
      { ...body, hours: { open: "25:00", close: "26:00" } },
      { ...body, offer_value: "400 visit https://x.example" },
      { ...body, offer_type: "discount", offer_value: "150" },
      { ...body, offer_type: "free_item", offer_value: "drink at x.example" },
    ];
    for (const b of bad) expect((await handleBlast(deps, b)).status).toBe(400);
    expect(sender.sent).toHaveLength(0);
    const good = [
      { ...body, offer_value: "2x" },
      { ...body, offer_type: "discount", offer_value: "20" },
      { ...body, offer_type: "free_item", offer_value: "glass of champagne" },
    ];
    for (const b of good) expect((await handleBlast(deps, b)).status).toBe(200);
  });
});
