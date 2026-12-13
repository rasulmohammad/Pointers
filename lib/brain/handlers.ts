import type {
  ErrorResponse,
  EventKind,
  EventRequest,
  EventResponse,
  MemberOptInRequest,
  MemberOptInResponse,
  Offer,
  ResultRow,
  ResultsResponse,
  SuggestionsResponse,
  Visit,
} from "../contract";
import { DIRECTIONS_WINDOW_MIN, MIN_GROUP_SIZE, nudgeLimits, REDEEM_WINDOW_HOURS } from "./assumptions";
import { decideNudge, PARTNER_RULE_PREFIX } from "./decide";
import { normalizePhone, type TextSender } from "./photon";
import { applyReply, parseReply } from "./replies";
import type { BrainRepo } from "./repo";
import { merchantStats } from "./stats";
import { computeSuggestions } from "./suggestions";
import { localParts, makeLocalDate } from "./time";
import { composeBody, offerPhrase, prettyName, TEXT_FOOTER, type WordingContext } from "./wording";

// The logic of each endpoint. The files in netlify/functions only build the deps and call these.

export interface Deps {
  repo: BrainRepo;
  sender: TextSender;
  now: () => Date;
  newId: (prefix: string) => string;
  env: Record<string, string | undefined>;
}

export interface HandlerResult<T> {
  status: number;
  body: T | ErrorResponse;
}

const fail = (status: number, error: string): HandlerResult<never> => ({ status, body: { error } });

// ---------- POST /api/event ----------

export function parseEventRequest(body: unknown): EventRequest | string {
  if (typeof body !== "object" || body === null) return "body must be a JSON object";
  const b = body as Record<string, unknown>;
  if (typeof b.member_id !== "string" || !b.member_id) return "member_id must be a non-empty string";
  if (typeof b.place_id !== "string" || !b.place_id) return "place_id must be a non-empty string";
  if (b.kind !== "near_partner" && b.kind !== "visited") return "kind must be near_partner or visited";
  if (!Number.isInteger(b.value_cents) || (b.value_cents as number) < 0) {
    return "value_cents must be a whole number of cents, 0 or more";
  }
  return { member_id: b.member_id, place_id: b.place_id, kind: b.kind as EventKind, value_cents: b.value_cents as number };
}

/** Start and end of the New York day that holds `now`, as ISO strings. */
export function dayBounds(now: Date): { from: string; to: string } {
  const p = localParts(now);
  return {
    from: makeLocalDate(p.year, p.month, p.dom, 0).toISOString(),
    to: makeLocalDate(p.year, p.month, p.dom + 1, 0).toISOString(),
  };
}

export async function handleEvent(deps: Deps, raw: unknown): Promise<HandlerResult<EventResponse>> {
  const req = parseEventRequest(raw);
  if (typeof req === "string") return fail(400, req);
  const { repo, now: clock } = deps;
  const now = clock();

  const member = await repo.getMember(req.member_id);
  if (!member) return fail(404, "member_id is not a known member");
  const place = await repo.getPlace(req.place_id);
  if (!place) return fail(400, "place_id is not a known place");

  const placeVisits = await repo.listPlaceVisits(place.id);
  const stats = merchantStats(placeVisits, now);

  if (req.kind === "visited") {
    // A visit counts for the newest open offer of this merchant, sent in the last 24 hours.
    const visit: Visit = {
      id: deps.newId("v"),
      member_id: member.id,
      place_id: place.id,
      timestamp: now.toISOString(),
      amount_cents: stats.avgCheckCents,
      simulated: member.simulated,
    };
    await repo.insertVisit(visit);
    const since = new Date(now.getTime() - REDEEM_WINDOW_HOURS * 3_600_000).toISOString();
    const open = await repo.findOpenOffer(member.id, place.id, since);
    if (!open) return { status: 200, body: { nudged: false, reason: "visit_recorded", offer: null, message: null } };
    await repo.markRedeemed(open.offer.id, now.toISOString(), visit.amount_cents);
    const redeemed: Offer = { ...open.offer, redeemed_at: now.toISOString(), spend_cents: visit.amount_cents };
    return { status: 200, body: { nudged: false, reason: "offer_redeemed", offer: redeemed, message: null } };
  }

  const rules = await repo.listActiveRules(place.id);
  const day = dayBounds(now);
  const decision = decideNudge({
    kind: req.kind,
    valueCents: req.value_cents,
    member,
    place,
    memberVisits: await repo.listMemberVisits(member.id),
    memberOffers: await repo.listMemberOffers(member.id),
    rules,
    sentTodayByRule: await repo.countSentByRule(
      rules.map((r) => r.id),
      day.from,
      day.to,
    ),
    stats,
    now,
    limits: nudgeLimits(deps.env),
    partner: await repo.getPartner(place.id),
  });
  if (!decision.nudge || !decision.rule || !decision.channel) {
    return { status: 200, body: { nudged: false, reason: decision.reason, offer: null, message: null } };
  }

  const ctx: WordingContext = {
    place,
    rule: decision.rule,
    valueCents: req.value_cents,
    endClock: decision.rule.hours.close,
  };
  const wording = await composeBody(ctx, deps.env);

  // Save the offer first, so a second event cannot pass the limits while the text is on its way.
  const offer: Offer = {
    id: deps.newId("o"),
    rule_id: decision.rule.id,
    member_id: member.id,
    sent_at: now.toISOString(),
    channel: decision.channel,
    redeemed_at: null,
    spend_cents: null,
    simulated: member.simulated,
  };
  if (decision.rule.id.startsWith(PARTNER_RULE_PREFIX)) await repo.ensureRule(decision.rule);
  await repo.insertOffer(offer);

  let reason = decision.reason;
  if (offer.channel === "photon_text" && member.phone) {
    try {
      await deps.sender.send(member.phone, wording.body + TEXT_FOOTER);
    } catch (err) {
      // A failed text does not lose the offer. The member still sees it in the app.
      console.error("event: text failed, using in_app", err instanceof Error ? err.message : err);
      await repo.setOfferChannel(offer.id, "in_app");
      offer.channel = "in_app";
      reason = "nudged_text_failed";
    }
  }
  return { status: 200, body: { nudged: true, reason, offer, message: wording.body } };
}

/**
 * One log line for each POST /api/event, so Netlify logs show why a text did or did not send.
 * channel=in_app means the server has no phone or no opt-in for this member.
 * Never logs a phone number or message text. The member id is cut short.
 */
export function eventLogLine(raw: unknown, status: number, body: unknown): string {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v ? v : "?");
  const member = str(r.member_id);
  const head = `event: status=${status} member=${member.length > 12 ? `${member.slice(0, 12)}…` : member} place=${str(r.place_id)} kind=${str(r.kind)}`;
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  if (typeof b.error === "string") return `${head} error=${b.error}`;
  const channel = (b.offer as { channel?: string } | null)?.channel ?? "none";
  return `${head} nudged=${String(b.nudged)} reason=${str(b.reason)} channel=${channel}`;
}

// ---------- POST /api/member ----------

const US_E164 = /^\+1\d{10}$/;

export function parseMemberOptInRequest(body: unknown): MemberOptInRequest | string {
  if (typeof body !== "object" || body === null) return "body must be a JSON object";
  const b = body as Record<string, unknown>;
  if (typeof b.member_id !== "string" || !b.member_id) return "member_id must be a non-empty string";
  if (b.member_id.length > 100) return "member_id must be 100 characters or fewer";
  // Only web members. The web app can never change a seeded simulated member.
  if (!b.member_id.startsWith("web_")) return "member_id must start with web_";
  if (typeof b.opted_in_texts !== "boolean") return "opted_in_texts must be true or false";
  // No opt-in, no stored phone. The server ignores any phone that comes with an opt-out.
  if (!b.opted_in_texts) return { member_id: b.member_id, phone: null, opted_in_texts: false };
  if (b.phone === null || b.phone === undefined) return "phone is required when opted_in_texts is true";
  if (typeof b.phone !== "string" || !US_E164.test(b.phone)) return "phone must be a US number like +12125550123";
  return { member_id: b.member_id, phone: b.phone, opted_in_texts: true };
}

export async function handleMemberOptIn(deps: Deps, raw: unknown): Promise<HandlerResult<MemberOptInResponse>> {
  const req = parseMemberOptInRequest(raw);
  if (typeof req === "string") return fail(400, req);
  const m = await deps.repo.upsertMemberOptIn(req);
  return { status: 200, body: { member_id: m.id, opted_in_texts: m.opted_in_texts } };
}

// ---------- GET /api/suggestions ----------

export async function handleSuggestions(deps: Deps, merchantId: string | null): Promise<HandlerResult<SuggestionsResponse>> {
  if (!merchantId) return fail(400, "merchant is required");
  const place = await deps.repo.getPlace(merchantId);
  if (!place) return fail(400, "merchant must be a known place ID");
  const [members, visits] = await Promise.all([deps.repo.listMembers(), deps.repo.listAllVisits()]);
  const suggestions = computeSuggestions({ place, members, visits, now: deps.now() });
  return { status: 200, body: { merchant_id: place.id, suggestions } };
}

// ---------- GET /api/results ----------

export async function handleResults(deps: Deps, merchantId: string | null): Promise<HandlerResult<ResultsResponse>> {
  if (!merchantId) return fail(400, "merchant is required");
  const place = await deps.repo.getPlace(merchantId);
  if (!place) return fail(400, "merchant must be a known place ID");
  const list = await deps.repo.listMerchantOffers(place.id);
  const rows = new Map<string, ResultRow>();
  const membersByRow = new Map<string, Set<string>>();
  for (const { offer, rule } of list) {
    const day = localParts(new Date(offer.sent_at)).dayKey;
    const key = `${rule.id}|${day}`;
    const row = rows.get(key) ?? { rule_id: rule.id, day, sent: 0, redeemed: 0, spend_cents: 0, cost_cents: 0 };
    const members = membersByRow.get(key) ?? new Set<string>();
    members.add(offer.member_id);
    membersByRow.set(key, members);
    row.sent += 1;
    if (offer.redeemed_at) {
      row.redeemed += 1;
      row.spend_cents += offer.spend_cents ?? 0;
      row.cost_cents += rule.offer_cost_cents;
    }
    rows.set(key, row);
  }
  // Rows hold totals only. They never hold a member ID.
  // A row with fewer than 5 members is not shown. docs/DESIGN.md: merchants never see small groups.
  const shown = [...rows].filter(([key]) => membersByRow.get(key)!.size >= MIN_GROUP_SIZE).map(([, row]) => row);
  const sorted = shown.sort((a, b) => b.day.localeCompare(a.day) || a.rule_id.localeCompare(b.rule_id));
  return { status: 200, body: { merchant_id: place.id, rows: sorted } };
}

// ---------- POST /api/photon/webhook ----------

interface InboundPayload {
  event?: string;
  message?: {
    id?: string;
    direction?: string;
    sender?: { id?: string };
    content?: { type?: string; text?: string };
  };
}

export interface WebhookResult {
  status: number;
  body: { ok: true; action: string } | ErrorResponse;
}

/**
 * Photon calls this for each text a member sends back. The caller checks the signature first.
 * The handler returns fast. Photon retries on a slow answer or an error status.
 */
export async function handleInboundText(deps: Deps, payload: unknown): Promise<WebhookResult> {
  const p = payload as InboundPayload;
  if (p?.event !== "messages" || !p.message) return { status: 200, body: { ok: true, action: "ignored_event" } };
  const msg = p.message;
  if (msg.direction !== "inbound" || msg.content?.type !== "text" || typeof msg.content.text !== "string") {
    return { status: 200, body: { ok: true, action: "ignored_content" } };
  }
  const phone = typeof msg.sender?.id === "string" ? normalizePhone(msg.sender.id) : null;
  if (!phone) return { status: 200, body: { ok: true, action: "ignored_sender" } };

  const member = await deps.repo.getMemberByPhone(phone);
  if (!member) return { status: 200, body: { ok: true, action: "unknown_sender" } };

  const now = deps.now();
  const since = new Date(now.getTime() - DIRECTIONS_WINDOW_MIN * 60_000).toISOString();
  const latest = await deps.repo.findLatestTextOffer(member.id, since);
  let openOffer = null;
  // A used offer still gets directions: staying 2 minutes near the place marks it used,
  // and the member may reply YES after that.
  if (latest) {
    const place = await deps.repo.getPlace(latest.rule.merchant_id);
    if (place) {
      const site = deps.env.URL;
      const orderUrl =
        site && deps.env.ORDER_AHEAD !== "false"
          ? `${site.replace(/\/$/, "")}/order?offer=${encodeURIComponent(latest.offer.id)}`
          : undefined;
      openOffer = {
        placeName: prettyName(place.name),
        address: place.address,
        lat: place.lat,
        lng: place.lng,
        offerText: offerPhrase(latest.rule),
        points: latest.rule.id.startsWith(PARTNER_RULE_PREFIX),
        orderUrl,
      };
    }
  }

  const result = applyReply({ kind: parseReply(msg.content.text), optedIn: member.opted_in_texts, openOffer });
  if (result.setOptedIn !== undefined) await deps.repo.setOptedIn(member.id, result.setOptedIn);
  if (result.replyText) {
    try {
      await deps.sender.send(phone, result.replyText);
    } catch (err) {
      // The opt-out is already saved. A failed confirmation text must not undo it.
      console.error("webhook: reply text failed", err instanceof Error ? err.message : err);
    }
  }
  return { status: 200, body: { ok: true, action: result.action } };
}
