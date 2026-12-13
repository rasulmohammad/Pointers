import type { ErrorResponse } from "../contract";
import type { BrainRepo, OfferWithRule } from "../brain/repo";
import { prettyName } from "../brain/wording";
import type { BiltCheckout } from "./bilt";
import { menuFor, REAL_MENU_PLACES, type MenuItem } from "./menu";

// Order ahead: the YES text links to /order?offer=<offer id>. The offer id is a random UUID,
// so the link works without a sign-in. The member picks items from a sample menu,
// pays on Bilt's hosted page (staging), and the paid order is saved as a visit.
// That visit makes the member a past customer of the place.

export interface OrderDeps {
  repo: BrainRepo;
  bilt: BiltCheckout;
  now: () => Date;
  /** Site origin for Bilt's return links, for example https://pointerss.netlify.app. */
  origin: string;
}

export interface OrderMenuResponse {
  placeName: string;
  address: string;
  items: MenuItem[];
  /** True when the items and prices come from the restaurant's own menu. */
  realMenu: boolean;
  /** The partner's Bilt points rate, for example 4 for 4x. Null when the place is not a partner. */
  pointsRate: number | null;
  paid: boolean;
}
export interface OrderPayResponse {
  payUrl: string;
}
export interface OrderConfirmResponse {
  paid: boolean;
  totalCents?: number;
}

export interface OrderResult {
  status: number;
  body: OrderMenuResponse | OrderPayResponse | OrderConfirmResponse | ErrorResponse;
}

/** An order link works for this long after the text. */
export const ORDER_LINK_HOURS = 24;
const MAX_QUANTITY = 10;
const PAID_STATUSES = new Set(["COMPLETED", "CAPTURED"]);

/**
 * Expected Bilt points for an order paid with Bilt: whole dollars times the partner rate.
 * The same rule as the place cards (src/ui/points.ts). An estimate: Bilt decides the real points.
 */
export function expectedPoints(totalCents: number, pointsRate: number | null): number {
  if (!pointsRate || totalCents <= 0) return 0;
  return Math.floor(totalCents / 100) * pointsRate;
}

const fail = (status: number, error: string): OrderResult => ({ status, body: { error } });
const visitId = (sessionId: string) => `v-bilt-${sessionId}`;

async function loadOffer(deps: OrderDeps, offerId: unknown): Promise<OfferWithRule | null> {
  if (typeof offerId !== "string" || !offerId || offerId.length > 100) return null;
  const found = await deps.repo.getOffer(offerId);
  if (!found) return null;
  const age = deps.now().getTime() - new Date(found.offer.sent_at).getTime();
  return age >= 0 && age <= ORDER_LINK_HOURS * 3_600_000 ? found : null;
}

async function alreadyPaid(deps: OrderDeps, o: OfferWithRule): Promise<boolean> {
  const visits = await deps.repo.listMemberVisits(o.offer.member_id);
  return visits.some(
    (v) => v.id.startsWith("v-bilt-") && v.place_id === o.rule.merchant_id && v.timestamp >= o.offer.sent_at,
  );
}

/** GET with { offer }, or POST with { action: "pay" | "confirm", ... }. */
export async function handleOrder(deps: OrderDeps, method: string, input: Record<string, unknown>): Promise<OrderResult> {
  const o = await loadOffer(deps, input.offer);
  if (!o) return fail(404, "This order link is not valid or has expired.");
  const place = await deps.repo.getPlace(o.rule.merchant_id);
  if (!place) return fail(404, "This order link is not valid or has expired.");
  const menu = menuFor(place.id);

  if (method === "GET") {
    return {
      status: 200,
      body: {
        placeName: prettyName(place.name),
        address: place.address,
        items: menu,
        realMenu: REAL_MENU_PLACES.has(place.id),
        pointsRate: (await deps.repo.getPartner(place.id))?.bilt_points_rate ?? null,
        paid: await alreadyPaid(deps, o),
      },
    };
  }

  if (input.action === "pay") {
    if (!Array.isArray(input.items) || input.items.length === 0) return fail(400, "Pick at least one item.");
    const lines = [];
    for (const raw of input.items as unknown[]) {
      const r = raw as { id?: unknown; quantity?: unknown };
      const item = menu.find((m) => m.id === r.id);
      const q = r.quantity;
      if (!item) return fail(400, "An item is not on this menu.");
      if (!Number.isInteger(q) || (q as number) < 1 || (q as number) > MAX_QUANTITY) {
        return fail(400, `Each quantity must be from 1 to ${MAX_QUANTITY}.`);
      }
      lines.push({ skuId: item.id, title: item.name, quantity: q as number, unitPriceCents: item.priceCents });
    }
    const back = `${deps.origin}/order?offer=${encodeURIComponent(o.offer.id)}`;
    const session = await deps.bilt.createSession({
      customerId: o.offer.member_id,
      // A new order id for each try, so a second Pay after a cancel opens a new session.
      orderId: `${o.offer.id}_${crypto.randomUUID().slice(0, 8)}`,
      items: lines,
      successUrl: `${back}&paid=1`,
      cancelUrl: back,
    });
    return { status: 200, body: { payUrl: session.payUrl } };
  }

  if (input.action === "confirm") {
    if (typeof input.sessionId !== "string" || !input.sessionId || input.sessionId.length > 100) {
      return fail(400, "sessionId is required.");
    }
    const session = await deps.bilt.getSession(input.sessionId);
    // The session must be paid and belong to this offer. Bilt is the source of truth, not the return URL.
    if (!session || !PAID_STATUSES.has(session.status) || !session.orderId.startsWith(`${o.offer.id}_`)) {
      return { status: 200, body: { paid: false } };
    }
    const id = visitId(input.sessionId);
    const visits = await deps.repo.listMemberVisits(o.offer.member_id);
    if (!visits.some((v) => v.id === id)) {
      const at = deps.now().toISOString();
      const member = await deps.repo.getMember(o.offer.member_id);
      await deps.repo.insertVisit({
        id,
        member_id: o.offer.member_id,
        place_id: place.id,
        timestamp: at,
        amount_cents: session.subtotalCents,
        simulated: member?.simulated ?? false,
      });
      if (!o.offer.redeemed_at) await deps.repo.markRedeemed(o.offer.id, at, session.subtotalCents);
    }
    return { status: 200, body: { paid: true, totalCents: session.subtotalCents } };
  }

  return fail(400, "action must be pay or confirm.");
}
