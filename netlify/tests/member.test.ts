import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryBiltRepo } from "../../lib/bilt/repo";
import { setBiltRepo } from "../../lib/bilt/server";
import type { EventResponse, Member, MemberOptInResponse, OfferRule, Place, Visit } from "../../lib/contract";
import { handleEvent, handleMemberOptIn, parseMemberOptInRequest, type Deps } from "../../lib/brain/handlers";
import { MockSender } from "../../lib/brain/photon";
import { MemoryRepo, WEB_MEMBER_HOME } from "../../lib/brain/repo";
import member from "../functions/member";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// The member function checks that the session cookie belongs to the member_id in the body.
let cookie = "";
beforeEach(async () => {
  vi.stubEnv("NETLIFY_DEV", "true");
  const bilt = new MemoryBiltRepo();
  await bilt.upsertMember("web_abc");
  cookie = `pointers_session=${await bilt.createSession("web_abc", 60_000)}`;
  setBiltRepo(bilt);
});
afterEach(() => setBiltRepo(null));

const post = (body: unknown, headers: Record<string, string> = { cookie }) =>
  member(
    new Request("http://localhost/api/member", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers }),
  );

const PHONE = "+12125550123";
const good = { member_id: "web_abc", phone: PHONE, opted_in_texts: true };

describe("parseMemberOptInRequest", () => {
  it("accepts an opt-in with a phone and an opt-out without one", () => {
    expect(parseMemberOptInRequest(good)).toEqual(good);
    expect(parseMemberOptInRequest({ member_id: "web_abc", phone: null, opted_in_texts: false })).toEqual({
      member_id: "web_abc",
      phone: null,
      opted_in_texts: false,
    });
  });
  it("stores no phone when opted_in_texts is false, whatever phone comes with it", () => {
    const out = { member_id: "web_abc", phone: null, opted_in_texts: false };
    expect(parseMemberOptInRequest({ ...good, opted_in_texts: false })).toEqual(out);
    expect(parseMemberOptInRequest({ member_id: "web_abc", phone: "", opted_in_texts: false })).toEqual(out);
    expect(parseMemberOptInRequest({ member_id: "web_abc", opted_in_texts: false })).toEqual(out);
  });
  it.each([
    ["not an object", "x"],
    ["null body", null],
    ["missing member_id", { phone: PHONE, opted_in_texts: true }],
    ["empty member_id", { ...good, member_id: "" }],
    ["member_id too long", { ...good, member_id: "web_" + "a".repeat(97) }],
    ["seeded member id", { ...good, member_id: "m1" }],
    ["phone without +1", { ...good, phone: "2125550123" }],
    ["phone too short", { ...good, phone: "+1212555012" }],
    ["non-US phone", { ...good, phone: "+442071234567" }],
    ["phone is a number", { ...good, phone: 12125550123 }],
    ["opt-in with phone missing", { member_id: "web_abc", opted_in_texts: true }],
    ["opted_in_texts not boolean", { ...good, opted_in_texts: "yes" }],
    ["opt-in without phone", { ...good, phone: null }],
  ])("rejects %s", (_name, body) => {
    expect(typeof parseMemberOptInRequest(body)).toBe("string");
  });
  it("accepts a member_id of exactly 100 characters", () => {
    expect(typeof parseMemberOptInRequest({ ...good, member_id: "web_" + "a".repeat(96) })).toBe("object");
  });
});

describe("member function (fakes)", () => {
  it("returns the contract shape", async () => {
    const res = await post(good);
    expect(res.status).toBe(200);
    expect((await res.json()) as MemberOptInResponse).toEqual({ member_id: "web_abc", opted_in_texts: true });
  });
  it("guards the method and the body", async () => {
    expect((await member(new Request("http://localhost/api/member"))).status).toBe(405);
    expect((await post("not json")).status).toBe(400);
    expect((await post({ ...good, member_id: "m1" })).status).toBe(400);
    expect((await post({ ...good, phone: "555" })).status).toBe(400);
  });
  it("refuses a web member without the matching session", async () => {
    expect((await post(good, {})).status).toBe(401);
    expect((await post({ ...good, member_id: "web_someone_else" })).status).toBe(403);
  });
  it("refuses a phone number on the public site, but still takes an opt-out", async () => {
    vi.stubEnv("NETLIFY_DEV", "");
    const res = await post(good);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "this is off on the public demo" });
    expect((await post({ member_id: "web_abc", phone: null, opted_in_texts: false })).status).toBe(200);
  });
  it("returns 503 when the database is not reachable", async () => {
    vi.stubEnv("FAKE_PLACES", "false");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await post(good)).status).toBe(503);
  });
});

// Wednesday 9 Dec 2026, 12:30 in New York. Inside the rule hours, outside quiet hours.
const NOW = new Date("2026-12-09T17:30:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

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
const visit = (m: string, ago: number): Visit => ({
  id: `${m}-${ago}`,
  member_id: m,
  place_id: place.id,
  timestamp: daysAgo(ago),
  amount_cents: 3000,
  simulated: false,
});
const seeded: Member = {
  id: "m1",
  home_lat: 40.7,
  home_lng: -74.0,
  linked_card_ids: ["c1"],
  opted_in_texts: false,
  phone: null,
  simulated: true,
};

function setup() {
  const repo = new MemoryRepo({ places: [place], rules: [rule], members: [structuredClone(seeded)] });
  const sender = new MockSender();
  let n = 0;
  const deps: Deps = { repo, sender, now: () => NOW, newId: (p) => `${p}-${++n}`, env: {} };
  return { repo, sender, deps };
}

describe("handleMemberOptIn", () => {
  it("creates a web member, then updates it", async () => {
    const { deps, repo } = setup();
    const first = await handleMemberOptIn(deps, good);
    expect(first).toEqual({ status: 200, body: { member_id: "web_abc", opted_in_texts: true } });
    expect(await repo.getMember("web_abc")).toEqual({
      id: "web_abc",
      home_lat: WEB_MEMBER_HOME.lat,
      home_lng: WEB_MEMBER_HOME.lng,
      linked_card_ids: [],
      opted_in_texts: true,
      phone: PHONE,
      simulated: false,
    });

    await handleMemberOptIn(deps, { ...good, phone: "+19175550199" });
    expect(repo.members.filter((m) => m.id === "web_abc")).toHaveLength(1);
    expect((await repo.getMember("web_abc"))?.phone).toBe("+19175550199");
  });
  it("clears the phone when the member opts out", async () => {
    const { deps, repo } = setup();
    await handleMemberOptIn(deps, good);
    const r = await handleMemberOptIn(deps, { member_id: "web_abc", phone: PHONE, opted_in_texts: false });
    expect(r.body).toEqual({ member_id: "web_abc", opted_in_texts: false });
    expect(await repo.getMember("web_abc")).toMatchObject({ opted_in_texts: false, phone: null });
  });
  it("gives a phone to one member only, so STOP reaches the member that gets texts", async () => {
    const { deps, repo } = setup();
    await handleMemberOptIn(deps, { ...good, member_id: "web_a" });
    await handleMemberOptIn(deps, { ...good, member_id: "web_b" });
    expect(await repo.getMember("web_a")).toMatchObject({ phone: null, opted_in_texts: false });
    expect(await repo.getMemberByPhone(PHONE)).toMatchObject({ id: "web_b", opted_in_texts: true });
  });
  it("returns 400 and never touches a seeded member", async () => {
    const { deps, repo } = setup();
    const r = await handleMemberOptIn(deps, { ...good, member_id: "m1" });
    expect(r.status).toBe(400);
    expect(await repo.getMember("m1")).toEqual(seeded);
  });
  it("makes the next nudge a Photon text for an opted-in member", async () => {
    const { deps, repo, sender } = setup();
    await handleMemberOptIn(deps, good);
    for (const ago of [30, 40, 50]) await repo.insertVisit(visit("web_abc", ago));
    const r = await handleEvent(deps, { member_id: "web_abc", place_id: place.id, kind: "near_partner", value_cents: 400 });
    expect((r.body as EventResponse).offer?.channel).toBe("photon_text");
    expect(sender.sent.map((s) => s.phone)).toEqual([PHONE]);
  });
  it("keeps the nudge in the app after an opt-out", async () => {
    const { deps, repo, sender } = setup();
    await handleMemberOptIn(deps, { member_id: "web_abc", phone: null, opted_in_texts: false });
    for (const ago of [30, 40, 50]) await repo.insertVisit(visit("web_abc", ago));
    const r = await handleEvent(deps, { member_id: "web_abc", place_id: place.id, kind: "near_partner", value_cents: 400 });
    expect((r.body as EventResponse).offer?.channel).toBe("in_app");
    expect(sender.sent).toHaveLength(0);
  });
});
