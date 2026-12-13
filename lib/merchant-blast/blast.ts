import type { ErrorResponse, Offer, OfferRule, OfferType } from "../contract";
import type { Deps, HandlerResult } from "../brain/handlers";
import { clockToMinutes, localParts } from "../brain/time";
import { prettyName } from "../brain/wording";
import { pastCustomers } from "./audience";
import { blastText, offerLabel } from "./message";
import { resolveMerchant } from "./resolve";

// POST /api/merchant/blast. The merchant console calls this when autopilot finds a slow hour.
// It texts the recent customers of the merchant a Bilt bonus for the given hours.
// The reply has counts only. It never holds a phone, a member ID or the message text.

/** The most texts for one merchant in one New York day. */
export const BLAST_CAP = 25;

export const NO_MATCH = "no clear match for merchant name";

export interface BlastRequest {
  merchant_name: string;
  offer_type: OfferType;
  offer_value: string;
  offer_cost_cents: number;
  hours: { open: string; close: string };
}

export interface BlastResponse {
  ok: true;
  merchant: { id: string; name: string };
  recipients: number;
  sent: number;
  failed: number;
  already_sent_today: boolean;
}

const OFFER_TYPES: OfferType[] = ["bonus_points", "free_item", "discount"];
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

// The offer value goes into a real text, so it must be a plain value: no links, no free text.
const OFFER_VALUE: Record<OfferType, { re: RegExp; hint: string }> = {
  bonus_points: { re: /^(\d{1,6}|\d{1,2}(\.\d)?x)$/i, hint: "points like 400, or a rate like 2x" },
  discount: { re: /^([1-9]\d?|100)$/, hint: "a percent from 1 to 100" },
  free_item: { re: /^[a-z][a-z '&-]{0,39}$/i, hint: "an item name of 40 letters or fewer" },
};

/** Postgres "unique violation". The driver puts the code on err.cause.code (RULES.md). */
const isDuplicate = (err: unknown) => {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  return e?.cause?.code === "23505" || e?.code === "23505";
};

const fail = (status: number, error: string): HandlerResult<never> => ({ status, body: { error } satisfies ErrorResponse });

export function parseBlastRequest(body: unknown): BlastRequest | string {
  if (typeof body !== "object" || body === null) return "body must be a JSON object";
  const b = body as Record<string, unknown>;
  if (typeof b.merchant_name !== "string" || !b.merchant_name.trim()) return "merchant_name must be a non-empty string";
  if (b.merchant_name.length > 200) return "merchant_name must be 200 characters or fewer";
  if (!OFFER_TYPES.includes(b.offer_type as OfferType)) return "offer_type must be bonus_points, free_item or discount";
  if (typeof b.offer_value !== "string" || !OFFER_VALUE[b.offer_type as OfferType].re.test(b.offer_value.trim())) {
    return `offer_value must be ${OFFER_VALUE[b.offer_type as OfferType].hint}`;
  }
  if (!Number.isInteger(b.offer_cost_cents) || (b.offer_cost_cents as number) < 0) {
    return "offer_cost_cents must be a whole number of cents, 0 or more";
  }
  const h = b.hours as Record<string, unknown> | null;
  if (typeof h !== "object" || h === null || typeof h.open !== "string" || typeof h.close !== "string") {
    return "hours must have open and close";
  }
  if (!CLOCK.test(h.open) || !CLOCK.test(h.close)) return "hours must be HH:MM, like 15:00";
  if (h.open >= h.close) return "hours.open must be before hours.close";
  return {
    merchant_name: b.merchant_name.trim(),
    offer_type: b.offer_type as OfferType,
    offer_value: b.offer_value.trim(),
    offer_cost_cents: b.offer_cost_cents as number,
    hours: { open: h.open, close: h.close },
  };
}

export async function handleBlast(deps: Deps, raw: unknown): Promise<HandlerResult<BlastResponse>> {
  const req = parseBlastRequest(raw);
  if (typeof req === "string") return fail(400, req);
  const { repo } = deps;
  const now = deps.now();
  if (localParts(now).minutes >= clockToMinutes(req.hours.close)) return fail(400, "hours.close has passed today in New York");

  const partnerPlaces = await repo.listPartnerPlaces();
  const match = resolveMerchant(req.merchant_name, partnerPlaces, partnerPlaces.map((p) => ({ place_id: p.id })));
  if (!match.ok) {
    // Candidate names are public place names. They help to fix the console name.
    console.log(`merchant-blast: no match, candidates=${match.candidates.map((c) => `${c.id}:${c.score}`).join(",") || "none"}`);
    return fail(404, NO_MATCH);
  }
  const place = match.place;
  const placeName = prettyName(place.name);

  // One rule for each merchant and New York day. Paused, so the nudge engine and the console rule list
  // do not use it. The inbound YES reply and the results page find it through the offer rows.
  const rule: OfferRule = {
    id: `autopilot_${place.id}_${localParts(now).dayKey}`,
    merchant_id: place.id,
    target_group: "nearby_slow_hour",
    offer_type: req.offer_type,
    offer_value: req.offer_value,
    offer_cost_cents: req.offer_cost_cents,
    hours: req.hours,
    daily_limit: BLAST_CAP,
    status: "paused",
    created_at: now.toISOString(),
  };
  await repo.ensureRule(rule);

  const [visits, members, merchantOffers] = await Promise.all([
    repo.listPlaceVisits(place.id),
    repo.listMembers(),
    repo.listMerchantOffers(place.id),
  ]);
  const found = pastCustomers(visits, members, place.id, now);
  const texted = new Set(merchantOffers.filter((o) => o.rule.id === rule.id).map((o) => o.offer.member_id));
  const fresh = found.filter((r) => !texted.has(r.member_id));
  // The cap counts every text for this rule today, also texts from earlier calls.
  const batch = fresh.slice(0, Math.max(0, BLAST_CAP - texted.size));

  const text = blastText({ placeName, offerLabel: offerLabel(req.offer_type, req.offer_value), ...req.hours });
  let sent = 0;
  let failed = 0;
  for (const r of batch) {
    // Save the offer first, so a second call does not text this member again.
    const offer: Offer = {
      id: deps.newId("o"),
      rule_id: rule.id,
      member_id: r.member_id,
      sent_at: now.toISOString(),
      channel: "photon_text",
      redeemed_at: null,
      spend_cents: null,
      simulated: r.simulated,
    };
    try {
      await repo.insertOffer(offer);
    } catch (err) {
      // A second call at the same time saved this member first. That call sends the text.
      if (isDuplicate(err)) continue;
      throw err;
    }
    try {
      await deps.sender.send(r.phone, text);
      sent++;
    } catch (err) {
      // A failed text does not lose the offer. The member still sees it in the app.
      console.error("merchant-blast: text failed, using in_app", err instanceof Error ? err.message : err);
      await repo.setOfferChannel(offer.id, "in_app");
      failed++;
    }
  }

  console.log(
    `merchant-blast: place=${place.id} rule=${rule.id} found=${found.length} already=${found.length - fresh.length} sent=${sent} failed=${failed}`,
  );
  return {
    status: 200,
    body: {
      ok: true,
      merchant: { id: place.id, name: placeName },
      recipients: Math.min(found.length, BLAST_CAP),
      sent,
      failed,
      already_sent_today: found.length > 0 && batch.length === 0,
    },
  };
}
