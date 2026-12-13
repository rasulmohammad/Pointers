import { describe, expect, it } from "vitest";
import type { Member, Offer, OfferRule, Partner, Place } from "../contract";
import { MemoryRepo } from "../brain/repo";
import type { BiltCheckout, CreateSessionInput, SessionState } from "./bilt";
import { expectedPoints, handleOrder, type OrderDeps } from "./order";

const NOW = new Date("2026-12-13T08:00:00Z");
const place: Place = {
  id: "nyc-50102230",
  name: "THE DINING ROOM / THE CHAMPAGNE & CAVIAR BAR AT RH GUESTHOUSE",
  address: "55 GANSEVOORT STREET, New York, NY 10014",
  lat: 40.7394,
  lng: -74.007,
  cuisine: "New American",
  hours: null,
  health_grade: null,
  source: "test",
} as Place;
const member = { id: "web_1", home_lat: 0, home_lng: 0, linked_card_ids: [], opted_in_texts: true, phone: "+12125550123", simulated: false } as Member;
const rule = { id: "pts_nyc-50102230", merchant_id: place.id } as OfferRule;
const offer = (over: Partial<Offer> = {}): Offer => ({
  id: "o-abc",
  rule_id: rule.id,
  member_id: member.id,
  sent_at: "2026-12-13T07:30:00Z",
  channel: "photon_text",
  redeemed_at: null,
  spend_cents: null,
  simulated: false,
  ...over,
});

class FakeBilt implements BiltCheckout {
  created: CreateSessionInput[] = [];
  sessions = new Map<string, SessionState>();
  async createSession(input: CreateSessionInput) {
    this.created.push(input);
    return { sessionId: "s1", payUrl: "https://staging.biltrewards.com/checkout/s1#launchCode=x" };
  }
  async getSession(id: string) {
    return this.sessions.get(id) ?? null;
  }
}

function setup(o: Offer = offer()) {
  const repo = new MemoryRepo({
    members: [member],
    places: [place],
    partners: [{ place_id: place.id, bilt_points_rate: 4 } as Partner],
    rules: [rule],
    offers: [o],
  });
  const bilt = new FakeBilt();
  const deps: OrderDeps = { repo, bilt, now: () => NOW, origin: "https://site.test" };
  return { repo, bilt, deps };
}

describe("order: menu", () => {
  it("returns the place and its sample menu for a recent offer", async () => {
    const { deps } = setup();
    const res = await handleOrder(deps, "GET", { offer: "o-abc" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ placeName: expect.stringContaining("Rh Guesthouse"), realMenu: true, pointsRate: 4, paid: false });
    expect((res.body as { items: unknown[] }).items.length).toBeGreaterThan(2);
  });
  it("hides an unknown or old offer", async () => {
    expect((await handleOrder(setup().deps, "GET", { offer: "nope" })).status).toBe(404);
    const old = setup(offer({ sent_at: "2026-12-11T07:00:00Z" }));
    expect((await handleOrder(old.deps, "GET", { offer: "o-abc" })).status).toBe(404);
  });
});

describe("order: pay", () => {
  it("prices items on the server and opens a Bilt session", async () => {
    const { deps, bilt } = setup();
    const res = await handleOrder(deps, "POST", {
      action: "pay",
      offer: "o-abc",
      items: [{ id: "lobster-roll", quantity: 2 }, { id: "oysters-half-dozen", quantity: 1 }],
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ payUrl: expect.stringContaining("staging.biltrewards.com") });
    const sent = bilt.created[0]!;
    expect(sent.customerId).toBe("web_1");
    expect(sent.orderId.startsWith("o-abc_")).toBe(true);
    expect(sent.items).toEqual([
      { skuId: "lobster-roll", title: "Lobster roll", quantity: 2, unitPriceCents: 3600 },
      { skuId: "oysters-half-dozen", title: "Oysters, half dozen", quantity: 1, unitPriceCents: 3000 },
    ]);
    expect(sent.successUrl).toBe("https://site.test/order?offer=o-abc&paid=1");
    expect(sent.cancelUrl).toBe("https://site.test/order?offer=o-abc");
  });
  it("refuses an empty cart, unknown items and bad quantities", async () => {
    const { deps } = setup();
    for (const items of [[], [{ id: "nope", quantity: 1 }], [{ id: "lobster-roll", quantity: 0 }], [{ id: "lobster-roll", quantity: 99 }]]) {
      expect((await handleOrder(deps, "POST", { action: "pay", offer: "o-abc", items })).status).toBe(400);
    }
  });
});

describe("order: confirm", () => {
  it("records one visit and marks the offer used after a completed payment", async () => {
    const { deps, bilt, repo } = setup();
    bilt.sessions.set("s1", { status: "COMPLETED", orderId: "o-abc_123", subtotalCents: 10200 });
    const first = await handleOrder(deps, "POST", { action: "confirm", offer: "o-abc", sessionId: "s1" });
    expect(first.body).toEqual({ paid: true, totalCents: 10200 });
    await handleOrder(deps, "POST", { action: "confirm", offer: "o-abc", sessionId: "s1" });
    expect(repo.visits).toEqual([
      expect.objectContaining({ id: "v-bilt-s1", member_id: "web_1", place_id: place.id, amount_cents: 10200 }),
    ]);
    expect(repo.offers[0]!.redeemed_at).not.toBeNull();
    expect((await handleOrder(deps, "GET", { offer: "o-abc" })).body).toMatchObject({ paid: true });
  });
  it("records nothing for an open session or a session of another order", async () => {
    const { deps, bilt, repo } = setup();
    bilt.sessions.set("s1", { status: "OPEN", orderId: "o-abc_1", subtotalCents: 100 });
    bilt.sessions.set("s2", { status: "COMPLETED", orderId: "o-other_1", subtotalCents: 100 });
    expect((await handleOrder(deps, "POST", { action: "confirm", offer: "o-abc", sessionId: "s1" })).body).toEqual({ paid: false });
    expect((await handleOrder(deps, "POST", { action: "confirm", offer: "o-abc", sessionId: "s2" })).body).toEqual({ paid: false });
    expect(repo.visits).toEqual([]);
  });
});

describe("expected rewards", () => {
  it("is the order total in dollars times the points rate, rounded down", () => {
    expect(expectedPoints(10200, 4)).toBe(408);
    expect(expectedPoints(3050, 1)).toBe(30);
    expect(expectedPoints(5000, null)).toBe(0);
  });
});
