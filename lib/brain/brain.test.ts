import { describe, expect, it } from "vitest";
import type { Member, Offer, OfferRule, Partner, Place, Visit } from "../contract";
import { decideNudge, isQuietHours, partnerRule, type DecideInput } from "./decide";
import { nudgeLimits } from "./assumptions";
import { memberGroups } from "./groups";
import { applyReply, parseReply } from "./replies";
import { merchantStats, describeHours } from "./stats";
import { computeSuggestions } from "./suggestions";
import { formatClock, isPlaceOpen, localParts, makeLocalDate } from "./time";
import { composeBody, dollars, offerPhrase, partnerBody, prettyName, templateBody, validateBody } from "./wording";

// Wednesday 9 Dec 2026, 12:30 in New York (17:30 UTC, winter time).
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

function member(id: string, over: Partial<Member> = {}): Member {
  return {
    id,
    home_lat: 40.7205,
    home_lng: -74.0005,
    linked_card_ids: [],
    opted_in_texts: false,
    phone: null,
    simulated: true,
    ...over,
  };
}

function visit(memberId: string, ago: number, placeId = place.id, amount = 2500): Visit {
  return { id: `${memberId}-${placeId}-${ago}`, member_id: memberId, place_id: placeId, timestamp: daysAgo(ago), amount_cents: amount, simulated: true };
}

/** A member with 3 visits 30, 40 and 50 days ago. */
const lapsedVisits = (id: string) => [visit(id, 30), visit(id, 40), visit(id, 50)];

const rule = (over: Partial<OfferRule> = {}): OfferRule => ({
  id: "r1",
  merchant_id: place.id,
  target_group: "lapsed_regular",
  offer_type: "free_item",
  offer_value: "Free dessert",
  offer_cost_cents: 600,
  hours: { open: "11:00", close: "17:00" },
  daily_limit: 10,
  status: "active",
  created_at: daysAgo(10),
  ...over,
});

function input(over: Partial<DecideInput> = {}): DecideInput {
  return {
    kind: "near_partner",
    valueCents: 500,
    member: member("m1"),
    place,
    memberVisits: lapsedVisits("m1"),
    memberOffers: [],
    rules: [rule()],
    sentTodayByRule: {},
    stats: { avgCheckCents: 2500, slowHours: [] },
    now: NOW,
    ...over,
  };
}

const offer = (over: Partial<Offer> = {}): Offer => ({
  id: "o1",
  rule_id: "r1",
  member_id: "m1",
  sent_at: daysAgo(0.1),
  channel: "in_app",
  redeemed_at: null,
  spend_cents: null,
  simulated: true,
  ...over,
});

describe("time", () => {
  it("reads New York time in winter and summer", () => {
    expect(localParts(NOW).hour).toBe(12);
    expect(localParts(NOW).dayName).toBe("wed");
    expect(localParts(new Date("2026-07-01T16:30:00Z")).hour).toBe(12);
  });
  it("builds a local date", () => {
    expect(makeLocalDate(2026, 12, 9, 12 * 60 + 30).toISOString()).toBe(NOW.toISOString());
  });
  it("formats clock times", () => {
    expect(formatClock("17:00")).toBe("5 PM");
    expect(formatClock("17:30")).toBe("5:30 PM");
    expect(formatClock("00:00")).toBe("12 AM");
  });
  it("treats unknown hours as open and checks known hours", () => {
    expect(isPlaceOpen(null, NOW)).toBe(true);
    expect(isPlaceOpen({ wed: [{ open: "09:00", close: "11:00" }] }, NOW)).toBe(false);
    expect(isPlaceOpen({ wed: [{ open: "09:00", close: "22:00" }] }, NOW)).toBe(true);
    expect(isPlaceOpen({ mon: [{ open: "09:00", close: "22:00" }] }, NOW)).toBe(false);
  });
  it("finds quiet hours", () => {
    expect(isQuietHours(NOW)).toBe(false);
    expect(isQuietHours(new Date("2026-12-10T02:30:00Z"))).toBe(true); // 21:30 local
    expect(isQuietHours(new Date("2026-12-09T12:00:00Z"))).toBe(true); // 07:00 local
  });
});

describe("replies", () => {
  it("lets STOP win", () => {
    expect(parseReply("stop")).toBe("STOP");
    expect(parseReply("Yes but STOP texting me")).toBe("STOP");
    expect(parseReply("Unsubscribe.")).toBe("STOP");
  });
  it("needs YES as the first word", () => {
    expect(parseReply("Yes!")).toBe("YES");
    expect(parseReply("yeah")).toBe("YES");
    expect(parseReply("maybe yes later")).toBe("UNKNOWN");
    expect(parseReply("")).toBe("UNKNOWN");
  });
  it("reads START and HELP", () => {
    expect(parseReply("START")).toBe("START");
    expect(parseReply("help")).toBe("HELP");
  });
  const open = { placeName: "Ruby's", address: "219 Mulberry St", lat: 40.72, lng: -74, offerText: "a free dessert" };
  it("STOP turns texts off, once", () => {
    expect(applyReply({ kind: "STOP", optedIn: true, openOffer: open })).toMatchObject({ action: "opted_out", setOptedIn: false });
    expect(applyReply({ kind: "STOP", optedIn: false, openOffer: open })).toEqual({ action: "already_out" });
  });
  it("stays silent after STOP until START", () => {
    expect(applyReply({ kind: "YES", optedIn: false, openOffer: open })).toEqual({ action: "already_out" });
    expect(applyReply({ kind: "START", optedIn: false, openOffer: null })).toMatchObject({ action: "restarted", setOptedIn: true });
  });
  it("YES gives directions or says there is no open offer", () => {
    const r = applyReply({ kind: "YES", optedIn: true, openOffer: open });
    expect(r.action).toBe("directions");
    expect(r.replyText).toContain("Ruby's");
    expect(r.replyText).toContain("maps.apple.com");
    expect(applyReply({ kind: "YES", optedIn: true, openOffer: null }).action).toBe("no_open_offer");
  });
});

describe("groups", () => {
  const stats = { avgCheckCents: 2500, slowHours: [] as number[] };
  it("finds a lapsed regular", () => {
    expect(memberGroups({ member: member("m1"), visits: lapsedVisits("m1"), place, stats, now: NOW })).toContain("lapsed_regular");
  });
  it("does not call a recent regular lapsed", () => {
    const v = [visit("m1", 2), visit("m1", 20), visit("m1", 40)];
    expect(memberGroups({ member: member("m1"), visits: v, place, stats, now: NOW })).not.toContain("lapsed_regular");
  });
  it("finds a new neighbor and ignores a far member", () => {
    expect(memberGroups({ member: member("m1"), visits: [], place, stats, now: NOW })).toEqual(["new_neighbor"]);
    const far = member("m2", { home_lat: 40.8, home_lng: -73.9 });
    expect(memberGroups({ member: far, visits: [], place, stats, now: NOW })).toEqual([]);
  });
  it("finds a member one visit from a milestone", () => {
    const v = [1, 2, 3, 4].map((n) => visit("m1", n));
    expect(memberGroups({ member: member("m1"), visits: v, place, stats, now: NOW })).toContain("near_milestone");
  });
});

describe("merchant stats", () => {
  it("falls back with no visits and finds slow hours with many", () => {
    expect(merchantStats([], NOW).avgCheckCents).toBe(2500);
    expect(merchantStats([], NOW).slowHours).toEqual([]);
    const busy: Visit[] = [];
    for (let i = 0; i < 60; i++) {
      // 12:00 local, 5 PM UTC in winter.
      busy.push({ ...visit(`m${i}`, 1 + (i % 30)), timestamp: new Date(Date.UTC(2026, 10, 1 + (i % 28), 17, 0)).toISOString() });
    }
    const s = merchantStats(busy, NOW);
    expect(s.slowHours).not.toContain(12);
    expect(s.slowHours).toContain(15);
  });
  it("describes hour ranges", () => {
    expect(describeHours([14, 15, 16, 19])).toEqual(["2 PM to 5 PM", "7 PM to 8 PM"]);
  });
});

describe("decideNudge", () => {
  it("nudges a lapsed regular and picks in-app without a phone", () => {
    const d = decideNudge(input());
    expect(d).toMatchObject({ nudge: true, reason: "nudged", group: "lapsed_regular", channel: "in_app" });
  });
  it("uses a text only with opt-in and a phone", () => {
    const m = member("m1", { opted_in_texts: true, phone: "+15551230000", simulated: false });
    expect(decideNudge(input({ member: m })).channel).toBe("photon_text");
    expect(decideNudge(input({ member: { ...m, opted_in_texts: false } })).channel).toBe("in_app");
    expect(decideNudge(input({ member: { ...m, phone: null } })).channel).toBe("in_app");
  });
  it("does not nudge for a visit", () => {
    expect(decideNudge(input({ kind: "visited" }))).toMatchObject({ nudge: false, reason: "visit_recorded" });
  });
  it("needs enough value", () => {
    expect(decideNudge(input({ valueCents: 100 })).reason).toBe("value_too_low");
  });
  it("respects quiet hours", () => {
    expect(decideNudge(input({ now: new Date("2026-12-10T02:30:00Z") })).reason).toBe("quiet_hours");
  });
  it("stops at 3 nudges in 24 hours", () => {
    const many = [offer({ id: "a", rule_id: "x" }), offer({ id: "b", rule_id: "y" }), offer({ id: "c", rule_id: "z" })];
    expect(decideNudge(input({ memberOffers: many })).reason).toBe("member_limit_reached");
  });
  it("has a 7-day cooldown for the same rule", () => {
    const d = decideNudge(input({ memberOffers: [offer({ sent_at: daysAgo(3) })] }));
    expect(d).toMatchObject({ nudge: false, reason: "rule_cooldown" });
    expect(decideNudge(input({ memberOffers: [offer({ sent_at: daysAgo(8) })] })).nudge).toBe(true);
  });
  it("applies the rule daily limit", () => {
    const d = decideNudge(input({ sentTodayByRule: { r1: 10 } }));
    expect(d).toMatchObject({ nudge: false, reason: "daily_limit_reached" });
  });
  it("applies the rule hours", () => {
    const d = decideNudge(input({ rules: [rule({ hours: { open: "17:00", close: "21:00" } })] }));
    expect(d.reason).toBe("outside_rule_hours");
  });
  it("handles rule hours that pass midnight", () => {
    const late = rule({ hours: { open: "11:00", close: "02:00" } });
    expect(decideNudge(input({ rules: [late] })).nudge).toBe(true);
  });
  it("ignores opening hours: nudges when the place is closed", () => {
    const closed = { ...place, hours: { wed: [{ open: "17:00", close: "22:00" }] } };
    expect(decideNudge(input({ place: closed })).nudge).toBe(true);
  });
  it("ignores a member outside the target group", () => {
    expect(decideNudge(input({ memberVisits: [] })).reason).toBe("not_in_target_group");
  });
  it("needs a rule", () => {
    expect(decideNudge(input({ rules: [] })).reason).toBe("no_active_rule");
  });
  it("picks the higher priority rule", () => {
    const rules = [rule({ id: "r2", target_group: "new_neighbor" }), rule({ id: "r1" })];
    expect(decideNudge(input({ rules })).rule?.id).toBe("r1");
  });
  it("fires a slow-hour rule only in a slow hour", () => {
    const slow = rule({ id: "r3", target_group: "nearby_slow_hour" });
    const v = [visit("m1", 2)];
    const base = { rules: [slow], memberVisits: v };
    expect(decideNudge(input({ ...base, stats: { avgCheckCents: 2500, slowHours: [15] } })).reason).toBe("not_in_target_group");
    expect(decideNudge(input({ ...base, stats: { avgCheckCents: 2500, slowHours: [12] } })).nudge).toBe(true);
  });
});

describe("decideNudge for a Bilt partner", () => {
  const partner: Partner = {
    place_id: place.id,
    bilt_points_rate: 4,
    perk: null,
    perk_value_cents: 0,
    accepts_bilt_cash: true,
    confirmed: true,
    source_url: null,
  };
  const texting = member("m1", { opted_in_texts: true, phone: "+15551230000", simulated: false });

  it("texts the points rate when the partner has no offer rule", () => {
    const d = decideNudge(input({ partner, rules: [], member: texting }));
    expect(d).toMatchObject({ nudge: true, reason: "nudged", channel: "photon_text" });
    expect(d.rule).toMatchObject({ id: "pts_nyc-1", merchant_id: "nyc-1", offer_type: "bonus_points", offer_value: "4x" });
  });
  it("lets a 1x partner in, even below the value floor", () => {
    const d = decideNudge(input({ partner: { ...partner, bilt_points_rate: 1 }, rules: [], valueCents: 50 }));
    expect(d.nudge).toBe(true);
    expect(d.rule?.offer_value).toBe("1x");
  });
  it("uses the partner rule when no merchant rule passes", () => {
    expect(decideNudge(input({ partner, memberVisits: [] })).rule?.id).toBe("pts_nyc-1");
  });
  it("keeps a merchant rule that passes", () => {
    expect(decideNudge(input({ partner })).rule?.id).toBe("r1");
  });
  it("still respects quiet hours and member limits, and ignores opening hours", () => {
    expect(decideNudge(input({ partner, rules: [], now: new Date("2026-12-10T02:30:00Z") })).reason).toBe("quiet_hours");
    const many = [offer({ id: "a" }), offer({ id: "b" }), offer({ id: "c" })];
    expect(decideNudge(input({ partner, rules: [], memberOffers: many })).reason).toBe("member_limit_reached");
    const closed = { ...place, hours: { wed: [{ open: "17:00", close: "22:00" }] } };
    expect(decideNudge(input({ partner, rules: [], place: closed })).nudge).toBe(true);
  });
  it("has a 7-day cooldown for the partner rule", () => {
    const sent = offer({ rule_id: "pts_nyc-1", sent_at: daysAgo(3) });
    expect(decideNudge(input({ partner, rules: [], memberOffers: [sent] })).reason).toBe("rule_cooldown");
  });
  it("still needs a rule at a place that is not a partner", () => {
    expect(decideNudge(input({ partner: null, rules: [] })).reason).toBe("no_active_rule");
  });
  it("builds a paused rule, so it never shows as a merchant rule", () => {
    expect(partnerRule(partner, NOW.toISOString())).toMatchObject({ status: "paused", offer_cost_cents: 0 });
  });
});

describe("suggestions", () => {
  const members: Member[] = [];
  const visits: Visit[] = [];
  for (let i = 0; i < 7; i++) {
    members.push(member(`l${i}`));
    visits.push(...lapsedVisits(`l${i}`));
  }
  // Only 3 new neighbors. This group must be dropped.
  for (let i = 0; i < 3; i++) members.push(member(`n${i}`));

  it("drops groups under 5 and keeps the rest", () => {
    const s = computeSuggestions({ place, members, visits, now: NOW });
    expect(s.map((x) => x.target_group)).toEqual(["lapsed_regular"]);
    expect(s[0]).toMatchObject({ group_size: 7, is_estimate: true });
  });
  it("uses the formula and never names a member", () => {
    const s = computeSuggestions({ place, members, visits, now: NOW })[0]!;
    // 7 members, (0.30 - 0.10) * 2500 each. Cost is 7 * 0.30 * 0.30 * 600.
    expect(s.expected_return_cents).toBe(3500);
    expect(s.expected_cost_cents).toBe(378);
    expect(JSON.stringify(s)).not.toMatch(/l\d|m\d/);
  });
});

describe("wording", () => {
  const ctx = { place: { name: "Ruby's" }, rule: { offer_type: "free_item" as const, offer_value: "Free dessert" }, valueCents: 400, endClock: "17:00" };
  it("builds a template with every fact", () => {
    const t = templateBody(ctx);
    expect(t).toContain("Ruby's");
    expect(t).toContain("$4");
    expect(t).toContain("a free dessert");
    expect(t).toContain("5 PM");
    expect(validateBody(t, ctx)).toBe(true);
  });
  it("fixes names in capitals", () => {
    expect(prettyName("FRANK RIDOLFI")).toBe("Frank Ridolfi");
    expect(prettyName("JOE'S PIZZA & BAR")).toBe("Joe's Pizza & Bar");
    expect(prettyName("Ruby's Kitchen")).toBe("Ruby's Kitchen");
    expect(prettyName("7-ELEVEN")).toBe("7-Eleven");
  });
  it("writes each offer type", () => {
    expect(offerPhrase({ offer_type: "bonus_points", offer_value: "500" })).toBe("500 bonus points");
    expect(offerPhrase({ offer_type: "discount", offer_value: "10" })).toBe("10% off");
    expect(dollars(450)).toBe("$4.50");
  });
  it("writes a points rate as Bilt points", () => {
    expect(offerPhrase({ offer_type: "bonus_points", offer_value: "4x" })).toBe("4x Bilt points");
  });
  it("words a partner text with the points rate and no AI", async () => {
    const pctx = { ...ctx, place: { name: "LA DEVOZIONE" }, rule: { offer_type: "bonus_points" as const, offer_value: "4x" } };
    expect(partnerBody(pctx)).toBe("Near you: La Devozione. Earn 4x Bilt points here today.");
    const f = (() => {
      throw new Error("must not call");
    }) as unknown as typeof fetch;
    expect(await composeBody(pctx, { FAKE_AI: "false", ANTHROPIC_API_KEY: "k" }, f)).toEqual({ body: partnerBody(pctx), source: "template" });
  });
  it("rejects a body that loses a fact or adds a link or opt-out", () => {
    expect(validateBody("Visit Ruby's for a free dessert until 5 PM.", ctx)).toBe(false); // no $4
    expect(validateBody(templateBody(ctx) + " https://x.co", ctx)).toBe(false);
    expect(validateBody(templateBody(ctx) + " Reply STOP", ctx)).toBe(false);
  });
  it("uses the template when FAKE_AI is not false", async () => {
    const r = await composeBody(ctx, { ANTHROPIC_API_KEY: "k" }, (() => {
      throw new Error("must not call");
    }) as unknown as typeof fetch);
    expect(r.source).toBe("template");
  });
  it("uses the AI text when it keeps the facts", async () => {
    const good = "Hey, Ruby's is close. About $4 back today and a free dessert just for you until 5 PM.";
    const f = (async () => new Response(JSON.stringify({ content: [{ type: "text", text: good }] }))) as unknown as typeof fetch;
    const r = await composeBody(ctx, { FAKE_AI: "false", ANTHROPIC_API_KEY: "k" }, f);
    expect(r).toEqual({ body: good, source: "ai" });
  });
  it("falls back when the AI loses a fact or fails", async () => {
    const bad = (async () => new Response(JSON.stringify({ content: [{ type: "text", text: "Come to Ruby's!" }] }))) as unknown as typeof fetch;
    expect((await composeBody(ctx, { FAKE_AI: "false", ANTHROPIC_API_KEY: "k" }, bad)).source).toBe("template");
    const boom = (async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;
    expect((await composeBody(ctx, { FAKE_AI: "false", ANTHROPIC_API_KEY: "k" }, boom)).source).toBe("template");
  });
});

describe("nudge mode (NUDGE_MODE)", () => {
  const secondsAgo = (s: number) => new Date(NOW.getTime() - s * 1000).toISOString();
  const quiet = new Date("2026-12-10T02:30:00Z"); // 21:30 in New York

  it("defaults to test mode", () => {
    expect(nudgeLimits({}).mode).toBe("test");
    expect(nudgeLimits({ NUDGE_MODE: "nonsense" }).mode).toBe("test");
  });

  it("test mode: 1 nudge every 20 seconds, no quiet hours, no rule limits", () => {
    const limits = nudgeLimits({ NUDGE_MODE: "test" });
    expect(decideNudge(input({ limits, memberOffers: [offer({ sent_at: secondsAgo(10) })] })).reason).toBe(
      "member_limit_reached",
    );
    expect(decideNudge(input({ limits, memberOffers: [offer({ sent_at: secondsAgo(25) })] })).nudge).toBe(true);
    expect(decideNudge(input({ limits, now: quiet, rules: [rule({ hours: { open: "00:00", close: "23:59" } })] })).reason).not.toBe(
      "quiet_hours",
    );
    expect(decideNudge(input({ limits, sentTodayByRule: { r1: 10 } })).nudge).toBe(true);
  });

  it("demo mode: 3 nudges in 10 minutes, no quiet hours, no rule limits", () => {
    const limits = nudgeLimits({ NUDGE_MODE: "demo" });
    expect(decideNudge(input({ limits, now: quiet, rules: [rule({ hours: { open: "00:00", close: "23:59" } })] })).reason).not.toBe(
      "quiet_hours",
    );
    const three = ["a", "b", "c"].map((id) => offer({ id, rule_id: id, sent_at: secondsAgo(120) }));
    expect(decideNudge(input({ limits, memberOffers: three })).reason).toBe("member_limit_reached");
    const old = ["a", "b", "c"].map((id) => offer({ id, rule_id: id, sent_at: secondsAgo(11 * 60) }));
    expect(decideNudge(input({ limits, memberOffers: old })).nudge).toBe(true);
    expect(decideNudge(input({ limits, sentTodayByRule: { r1: 10 } })).nudge).toBe(true);
  });

  it("live mode keeps the design rules", () => {
    const limits = nudgeLimits({ NUDGE_MODE: "live" });
    expect(decideNudge(input({ limits, now: quiet })).reason).toBe("quiet_hours");
    expect(decideNudge(input({ limits, sentTodayByRule: { r1: 10 } })).reason).toBe("daily_limit_reached");
    expect(decideNudge(input({ limits, memberOffers: [offer({ sent_at: daysAgo(3) })] })).reason).toBe("rule_cooldown");
  });
});
