import { describe, expect, it } from "vitest";
import type { EventResponse, Member, Offer, OfferRule, Partner, Place, ResultsResponse, SuggestionsResponse, Visit } from "../contract";
import { eventLogLine, handleEvent, handleInboundText, handleResults, handleSuggestions, type Deps } from "./handlers";
import { createSpectrumSender, MockSender, normalizePhone, type SpectrumModule } from "./photon";
import { fakeResultsResponse } from "../fakes";
import { MemoryRepo } from "./repo";
import { signSpectrumBody, verifySpectrumSignature } from "./signature";

// Wednesday 9 Dec 2026, 12:30 in New York.
const NOW = new Date("2026-12-09T17:30:00Z");
const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY).toISOString();

const place: Place = {
  id: "nyc-1",
  name: "Ruby's",
  address: "219 Mulberry St",
  lat: 40.72,
  lng: -74.0,
  cuisine: null,
  hours: null,
  health_grade: "A",
  source: "test",
};
const rule: OfferRule = {
  id: "r1",
  merchant_id: place.id,
  target_group: "lapsed_regular",
  offer_type: "free_item",
  offer_value: "Free dessert",
  offer_cost_cents: 600,
  hours: { open: "11:00", close: "17:00" },
  daily_limit: 2,
  status: "active",
  created_at: daysAgo(5),
};
const member = (id: string, over: Partial<Member> = {}): Member => ({
  id,
  home_lat: 40.7205,
  home_lng: -74.0005,
  linked_card_ids: [],
  opted_in_texts: false,
  phone: null,
  simulated: true,
  ...over,
});
const visit = (m: string, ago: number): Visit => ({
  id: `${m}-${ago}`,
  member_id: m,
  place_id: place.id,
  timestamp: daysAgo(ago),
  amount_cents: 3000,
  simulated: true,
});
const lapsed = (m: string) => [visit(m, 30), visit(m, 40), visit(m, 50)];

function setup(seed: { members?: Member[]; visits?: Visit[]; offers?: Offer[]; rules?: OfferRule[]; partners?: Partner[] } = {}) {
  const repo = new MemoryRepo({
    places: [place],
    partners: seed.partners ?? [],
    rules: seed.rules ?? [rule],
    members: seed.members ?? [member("m1", { opted_in_texts: true, phone: "+12125550123", simulated: false })],
    visits: seed.visits ?? lapsed("m1"),
    offers: seed.offers ?? [],
  });
  const sender = new MockSender();
  let n = 0;
  const deps: Deps = { repo, sender, now: () => NOW, newId: (p) => `${p}-${++n}`, env: {} };
  return { repo, sender, deps };
}

const ev = (over: Record<string, unknown> = {}) => ({ member_id: "m1", place_id: place.id, kind: "near_partner", value_cents: 400, ...over });

describe("handleEvent", () => {
  it("nudges, saves the offer and sends one text", async () => {
    const { deps, repo, sender } = setup();
    const r = await handleEvent(deps, ev());
    const body = r.body as EventResponse;
    expect(r.status).toBe(200);
    expect(body).toMatchObject({ nudged: true, reason: "nudged" });
    expect(body.offer).toMatchObject({ rule_id: "r1", member_id: "m1", channel: "photon_text", redeemed_at: null });
    expect(body.message).toContain("a free dessert");
    expect(repo.offers).toHaveLength(1);
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]!.text).toContain("Reply YES for directions, STOP to opt out.");
    expect(sender.sent[0]!.phone).toBe("+12125550123");
  });
  it("texts the points rate at a Bilt partner with no offer rule, then YES gives directions", async () => {
    const partner: Partner = {
      place_id: place.id,
      bilt_points_rate: 4,
      perk: null,
      perk_value_cents: 0,
      accepts_bilt_cash: true,
      confirmed: true,
      source_url: null,
    };
    const { deps, repo, sender } = setup({ rules: [], partners: [partner], visits: [] });
    const body = (await handleEvent(deps, ev({ value_cents: 50 }))).body as EventResponse;
    expect(body).toMatchObject({ nudged: true, reason: "nudged" });
    expect(body.offer).toMatchObject({ rule_id: "pts_nyc-1", channel: "photon_text" });
    expect(repo.rules.map((r) => r.id)).toEqual(["pts_nyc-1"]);
    expect(sender.sent[0]!.text).toBe("Near you: Ruby's. Earn 4x Bilt points here today. Reply YES for directions, STOP to opt out.");
    // A second event saves the rule once only.
    await handleEvent(deps, ev({ value_cents: 50 }));
    expect(repo.rules).toHaveLength(1);
    sender.sent.length = 0;
    const yes = { event: "messages", message: { direction: "inbound", sender: { id: "+12125550123" }, content: { type: "text", text: "YES" } } };
    await handleInboundText(deps, yes);
    expect(sender.sent[0]!.text).toContain("maps.apple.com");
    expect(sender.sent[0]!.text).toContain("Pay with your Bilt card to earn 4x Bilt points.");
    expect(sender.sent[0]!.text).not.toContain("Show this text");
  });
  it("sends no text without opt-in", async () => {
    const { deps, sender } = setup({ members: [member("m1", { phone: "+12125550123" })] });
    const body = (await handleEvent(deps, ev())).body as EventResponse;
    expect(body.offer?.channel).toBe("in_app");
    expect(sender.sent).toHaveLength(0);
  });
  it("keeps the offer in the app when the text fails", async () => {
    const { deps, repo, sender } = setup();
    sender.failWith = new Error("Target not allowed for this project line");
    const body = (await handleEvent(deps, ev())).body as EventResponse;
    expect(body).toMatchObject({ nudged: true, reason: "nudged_text_failed" });
    expect(body.offer?.channel).toBe("in_app");
    expect(repo.offers[0]!.channel).toBe("in_app");
  });
  it("does not nudge twice for the same rule", async () => {
    const { deps } = setup();
    deps.env = { NUDGE_MODE: "live" };
    await handleEvent(deps, ev());
    const second = (await handleEvent(deps, ev())).body as EventResponse;
    expect(second).toMatchObject({ nudged: false, reason: "rule_cooldown", offer: null });
  });
  it("stops at the rule daily limit", async () => {
    const members = ["m1", "m2", "m3"].map((id) => member(id));
    const { deps } = setup({ members, visits: members.flatMap((m) => lapsed(m.id)) });
    deps.env = { NUDGE_MODE: "live" };
    const reasons: string[] = [];
    for (const id of ["m1", "m2", "m3"]) reasons.push(((await handleEvent(deps, ev({ member_id: id }))).body as EventResponse).reason);
    expect(reasons).toEqual(["nudged", "nudged", "daily_limit_reached"]);
  });
  it("returns the reason when it does not nudge", async () => {
    const { deps } = setup();
    expect(((await handleEvent(deps, ev({ value_cents: 50 }))).body as EventResponse).reason).toBe("value_too_low");
  });
  it("records a visit and redeems the open offer", async () => {
    const { deps, repo } = setup();
    await handleEvent(deps, ev());
    const r = (await handleEvent(deps, ev({ kind: "visited" }))).body as EventResponse;
    expect(r).toMatchObject({ nudged: false, reason: "offer_redeemed" });
    expect(r.offer?.redeemed_at).toBe(NOW.toISOString());
    expect(r.offer?.spend_cents).toBe(3000);
    expect(repo.visits.filter((v) => v.id.startsWith("v-"))).toHaveLength(1);
  });
  it("records a visit with no offer", async () => {
    const { deps } = setup();
    expect(((await handleEvent(deps, ev({ kind: "visited" }))).body as EventResponse).reason).toBe("visit_recorded");
  });
  it("rejects bad input and unknown ids", async () => {
    const { deps } = setup();
    expect((await handleEvent(deps, null)).status).toBe(400);
    expect((await handleEvent(deps, ev({ kind: "walked" }))).status).toBe(400);
    expect((await handleEvent(deps, ev({ value_cents: 4.5 }))).status).toBe(400);
    expect((await handleEvent(deps, ev({ member_id: "nope" }))).status).toBe(404);
    expect((await handleEvent(deps, ev({ place_id: "p1" }))).status).toBe(400);
  });
});

describe("handleSuggestions and handleResults", () => {
  const members: Member[] = [];
  const visits: Visit[] = [];
  for (let i = 0; i < 6; i++) {
    members.push(member(`l${i}`));
    visits.push(...lapsed(`l${i}`));
  }
  it("returns groups only", async () => {
    const { deps } = setup({ members, visits });
    const r = await handleSuggestions(deps, place.id);
    const body = r.body as SuggestionsResponse;
    expect(body.merchant_id).toBe(place.id);
    expect(body.suggestions[0]).toMatchObject({ target_group: "lapsed_regular", group_size: 6, is_estimate: true });
    expect(JSON.stringify(body)).not.toMatch(/"l\d"|member_id|phone/);
  });
  it("rejects a missing or unknown merchant", async () => {
    const { deps } = setup();
    expect((await handleSuggestions(deps, null)).status).toBe(400);
    expect((await handleSuggestions(deps, "p1")).status).toBe(400);
    expect((await handleResults(deps, null)).status).toBe(400);
    expect((await handleResults(deps, "p1")).status).toBe(400);
  });
  const sent = (id: string, memberId: string, sentAt: string, spend: number | null): Offer => ({
    id,
    rule_id: "r1",
    member_id: memberId,
    sent_at: sentAt,
    channel: "in_app",
    redeemed_at: spend === null ? null : sentAt,
    spend_cents: spend,
    simulated: true,
  });
  it("totals offers for each rule and day", async () => {
    const offers: Offer[] = [
      sent("a", "m1", NOW.toISOString(), 3000),
      ...["m2", "m3", "m4", "m5"].map((m, i) => sent(`b${i}`, m, NOW.toISOString(), null)),
      ...["m1", "m2", "m3", "m4", "m5", "m6"].map((m, i) => sent(`c${i}`, m, daysAgo(1), i === 0 ? 2000 : null)),
    ];
    const { deps } = setup({ offers });
    const body = (await handleResults(deps, place.id)).body as ResultsResponse;
    expect(body.rows).toEqual([
      { rule_id: "r1", day: "2026-12-09", sent: 5, redeemed: 1, spend_cents: 3000, cost_cents: 600 },
      { rule_id: "r1", day: "2026-12-08", sent: 6, redeemed: 1, spend_cents: 2000, cost_cents: 600 },
    ]);
    expect(JSON.stringify(body)).not.toMatch(/member/);
  });
  it("hides a rule and day with fewer than 5 members", async () => {
    const offers: Offer[] = [
      ...["m1", "m2", "m3", "m4"].map((m, i) => sent(`a${i}`, m, NOW.toISOString(), 1000)),
      ...["m1", "m2", "m3", "m4", "m5"].map((m, i) => sent(`b${i}`, m, daysAgo(1), null)),
    ];
    const { deps } = setup({ offers });
    const body = (await handleResults(deps, place.id)).body as ResultsResponse;
    expect(body.rows.map((r) => r.day)).toEqual(["2026-12-08"]);
  });
  it("counts members, not offers: 5 offers to 4 members stay hidden", async () => {
    const offers: Offer[] = ["m1", "m2", "m3", "m4", "m4"].map((m, i) => sent(`a${i}`, m, NOW.toISOString(), null));
    const { deps } = setup({ offers });
    const body = (await handleResults(deps, place.id)).body as ResultsResponse;
    expect(body.rows).toEqual([]);
  });
  it("keeps the fake results free of small groups", () => {
    expect(fakeResultsResponse.rows.every((r) => r.sent >= 5)).toBe(true);
  });
});

describe("handleInboundText", () => {
  const msg = (text: string, sender = "+12125550123", over: Record<string, unknown> = {}) => ({
    event: "messages",
    message: { id: "spc-msg-1", direction: "inbound", sender: { id: sender }, content: { type: "text", text }, ...over },
  });
  it("STOP opts the member out and confirms once", async () => {
    const { deps, repo, sender } = setup();
    const r = await handleInboundText(deps, msg("STOP"));
    expect(r.body).toEqual({ ok: true, action: "opted_out" });
    expect(repo.members[0]!.opted_in_texts).toBe(false);
    expect(sender.sent).toHaveLength(1);
    // A repeated STOP changes nothing and sends nothing.
    await handleInboundText(deps, msg("stop"));
    expect(sender.sent).toHaveLength(1);
  });
  it("sends no nudge text after STOP", async () => {
    const { deps, sender } = setup();
    await handleInboundText(deps, msg("STOP"));
    sender.sent.length = 0;
    const body = (await handleEvent(deps, ev())).body as EventResponse;
    expect(body.offer?.channel).toBe("in_app");
    expect(sender.sent).toHaveLength(0);
  });
  it("START opts back in", async () => {
    const { deps, repo } = setup({ members: [member("m1", { phone: "+12125550123", opted_in_texts: false })] });
    await handleInboundText(deps, msg("START"));
    expect(repo.members[0]!.opted_in_texts).toBe(true);
  });
  it("YES sends directions to the latest text offer", async () => {
    const { deps, sender } = setup();
    await handleEvent(deps, ev());
    sender.sent.length = 0;
    const r = await handleInboundText(deps, msg("Yes"));
    expect(r.body).toEqual({ ok: true, action: "directions" });
    expect(sender.sent[0]!.text).toContain("maps.apple.com");
    expect(sender.sent[0]!.text).toContain("a free dessert");
  });
  it("YES adds an order-ahead link when the site URL is known", async () => {
    const { deps, sender, repo } = setup();
    deps.env = { URL: "https://site.test" };
    await handleEvent(deps, ev());
    sender.sent.length = 0;
    await handleInboundText(deps, msg("Y"));
    const offerId = repo.offers[repo.offers.length - 1]!.id;
    expect(sender.sent[0]!.text).toContain(`https://site.test/order?offer=${offerId}`);
  });
  it("YES leaves out the link when ORDER_AHEAD is false", async () => {
    const { deps, sender } = setup();
    deps.env = { URL: "https://site.test", ORDER_AHEAD: "false" };
    await handleEvent(deps, ev());
    sender.sent.length = 0;
    await handleInboundText(deps, msg("Y"));
    expect(sender.sent[0]!.text).not.toContain("/order");
  });
  it("YES still gives directions after the stay marked the offer used", async () => {
    const { deps, sender, repo } = setup();
    await handleEvent(deps, ev());
    repo.offers[repo.offers.length - 1]!.redeemed_at = NOW.toISOString();
    sender.sent.length = 0;
    expect(((await handleInboundText(deps, msg("yes"))).body as { action: string }).action).toBe("directions");
  });
  it("YES with no open offer says so", async () => {
    const { deps, sender } = setup();
    expect(((await handleInboundText(deps, msg("yes"))).body as { action: string }).action).toBe("no_open_offer");
    expect(sender.sent).toHaveLength(1);
  });
  it("matches the sender in other phone formats", async () => {
    const { deps, repo } = setup();
    await handleInboundText(deps, msg("STOP", "(212) 555-0123"));
    expect(repo.members[0]!.opted_in_texts).toBe(false);
  });
  it("ignores unknown senders, other events and other content", async () => {
    const { deps, sender } = setup();
    expect(((await handleInboundText(deps, msg("STOP", "+19998887777"))).body as { action: string }).action).toBe("unknown_sender");
    expect(((await handleInboundText(deps, { event: "other" })).body as { action: string }).action).toBe("ignored_event");
    expect(((await handleInboundText(deps, msg("x", "+12125550123", { content: { type: "attachment" } }))).body as { action: string }).action).toBe("ignored_content");
    expect(((await handleInboundText(deps, msg("x", "+12125550123", { direction: "outbound" }))).body as { action: string }).action).toBe("ignored_content");
    expect(sender.sent).toHaveLength(0);
  });
  it("keeps the opt-out when the confirmation text fails", async () => {
    const { deps, repo, sender } = setup();
    sender.failWith = new Error("down");
    const r = await handleInboundText(deps, msg("STOP"));
    expect(r.status).toBe(200);
    expect(repo.members[0]!.opted_in_texts).toBe(false);
  });
});

describe("signature", () => {
  const secret = "s3cret";
  const body = '{"event":"messages"}';
  const ts = "1800000000";
  const sig = signSpectrumBody(secret, ts, body);
  it("accepts a good signature", () => {
    expect(verifySpectrumSignature({ secret, timestamp: ts, signature: sig, rawBody: body, nowSec: 1800000100 })).toEqual({ ok: true });
  });
  it("rejects a bad body, a bad secret, a stale time and missing headers", () => {
    const base = { secret, timestamp: ts, signature: sig, rawBody: body, nowSec: 1800000100 };
    expect(verifySpectrumSignature({ ...base, rawBody: body + " " })).toMatchObject({ ok: false, status: 401 });
    expect(verifySpectrumSignature({ ...base, secret: "other" })).toMatchObject({ ok: false, status: 401 });
    expect(verifySpectrumSignature({ ...base, nowSec: 1800001000 })).toMatchObject({ ok: false, status: 400 });
    expect(verifySpectrumSignature({ ...base, signature: null })).toMatchObject({ ok: false, status: 400 });
    expect(verifySpectrumSignature({ ...base, signature: "v0=abc" })).toMatchObject({ ok: false, status: 401 });
  });
});

describe("photon sender", () => {
  it("normalizes phone numbers", () => {
    expect(normalizePhone("(212) 555-0123")).toBe("+12125550123");
    expect(normalizePhone("1 212 555 0123")).toBe("+12125550123");
    expect(normalizePhone("+44 20 7946 0958")).toBe("+442079460958");
    expect(normalizePhone("12345")).toBeNull();
  });
  it("sends through the SDK and connects once", async () => {
    const calls: string[] = [];
    let connects = 0;
    const sdk: SpectrumModule = {
      Spectrum: async () => {
        connects++;
        return { app: true };
      },
      text: (b) => ({ text: b }),
      imessage: Object.assign(
        () => ({
          user: async (p: string) => ({ phone: p }),
          space: { create: async () => ({ send: async (c: unknown) => void calls.push(JSON.stringify(c)) }) },
        }),
        { config: () => ({}) },
      ),
    };
    const s = createSpectrumSender({ projectId: "p", projectSecret: "s", loadSdk: async () => sdk });
    await s.send("+12125550123", "hi");
    await s.send("+12125550123", "again");
    expect(connects).toBe(1);
    expect(calls).toEqual(['{"text":"hi"}', '{"text":"again"}']);
  });
  it("does not cache a failed connect", async () => {
    let tries = 0;
    const s = createSpectrumSender({
      projectId: "p",
      projectSecret: "s",
      loadSdk: async () => {
        tries++;
        throw new Error("no sdk");
      },
    });
    await expect(s.send("+12125550123", "x")).rejects.toThrow("no sdk");
    await expect(s.send("+12125550123", "x")).rejects.toThrow("no sdk");
    expect(tries).toBe(2);
  });
});

describe("eventLogLine", () => {
  const req = { member_id: "web_demo_abcdefghijklmnop", place_id: "nyc-1", kind: "near_partner" };

  it("shows the decision, the channel and a short member id, never a phone", () => {
    const offer = { channel: "in_app" } as Offer;
    const line = eventLogLine(req, 200, { nudged: true, reason: "nudged", offer, message: "Hi" });
    expect(line).toBe(
      "event: status=200 member=web_demo_abc… place=nyc-1 kind=near_partner nudged=true reason=nudged channel=in_app",
    );
  });

  it("shows a refused request with its error", () => {
    expect(eventLogLine(req, 403, { error: "member_id does not match the session" })).toBe(
      "event: status=403 member=web_demo_abc… place=nyc-1 kind=near_partner error=member_id does not match the session",
    );
  });

  it("copes with a body that is not an object", () => {
    expect(eventLogLine(null, 400, { error: "body must be JSON" })).toBe(
      "event: status=400 member=? place=? kind=? error=body must be JSON",
    );
  });
});
