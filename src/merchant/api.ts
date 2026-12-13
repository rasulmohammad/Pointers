// Calls from the merchant console to Netlify Functions.

import type { ErrorResponse, OfferRule, RulesRequest, RulesResponse } from "../../lib/contract";

export type SaveRule = (rule: RulesRequest) => Promise<OfferRule>;

/** POST /api/rules. Throws an Error with a message the merchant can read. */
export const postRule: SaveRule = async (rule) => {
  let res: Response;
  try {
    res = await fetch("/api/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rule),
    });
  } catch {
    throw new Error("Could not reach the server. Check the connection and try again.");
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ErrorResponse | null;
    throw new Error(body?.error ? `Not saved: ${body.error}.` : `Not saved (error ${res.status}). Try again.`);
  }
  return ((await res.json()) as RulesResponse).rule;
};

/** For the demo page with ?fake: saves in memory only. */
export const fakeSaveRule: SaveRule = async (rule) => ({
  ...rule,
  id: `r-local-${Date.now()}`,
  status: "active",
  created_at: new Date().toISOString(),
});

/** POST /api/merchant/blast: texts the merchant's past customers about a boost. */
export interface BlastRequest {
  merchant_name: string;
  offer_type: RulesRequest["offer_type"];
  offer_value: string;
  offer_cost_cents: number;
  hours: { open: string; close: string };
}

/** Counts only. The reply never names a member or a phone number. */
export interface BlastReply {
  ok: true;
  merchant: { id: string; name: string };
  recipients: number;
  sent: number;
  failed: number;
  already_sent_today: boolean;
}

/** Throws an Error with the server's error text on a non-2xx reply. */
export async function postBlast(req: BlastRequest): Promise<BlastReply> {
  let res: Response;
  try {
    res = await fetch("/api/merchant/blast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    });
  } catch {
    throw new Error("Could not reach the server. Check the connection and try again.");
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ErrorResponse | null;
    throw new Error(body?.error || `Text blast failed (error ${res.status}).`);
  }
  return (await res.json()) as BlastReply;
}

/** The notice for the merchant. Counts only. */
export function blastNotice(r: BlastReply): string {
  return `Texted ${r.sent} past ${r.sent === 1 ? "customer" : "customers"} from the last 7 days.`;
}

/**
 * Returns a function to call each time the autopilot boost changes.
 * It sends one text blast when a boost starts after a time with no boost, as in "Play the afternoon".
 * A boost that already runs when the page loads sends nothing: on load the autopilot replays the day
 * up to a slow hour at once. A raise (a new rule with no gap) sends nothing. Each new Play sends again.
 * It returns null when it sends nothing. Otherwise it returns the notice and, on success, the merchant ID.
 */
export function makeBoostBlaster() {
  // True after the blaster saw "no boost". Only then can a boost start send a blast.
  let armed = false;
  return (merchantName: string, rule: RulesRequest | null): Promise<{ notice: string; merchantId?: string }> | null => {
    if (!rule) {
      armed = true;
      return null;
    }
    if (!armed) return null;
    armed = false;
    const { offer_type, offer_value, offer_cost_cents, hours } = rule;
    return postBlast({ merchant_name: merchantName, offer_type, offer_value, offer_cost_cents, hours: { open: hours.open, close: hours.close } }).then(
      (r) => ({ notice: blastNotice(r), merchantId: r.merchant.id }),
      (err: unknown) => {
        return { notice: `Text blast not sent: ${err instanceof Error ? err.message.replace(/\.$/, "") : "unknown error"}.` };
      },
    );
  };
}
