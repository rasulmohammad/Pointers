// The offer rule form state and its conversion to a POST /rules body.

import type { OfferRule, OfferType, OpenHours, RulesRequest, Suggestion, TargetGroup } from "../../lib/contract";
import { validateRule } from "../../lib/validate-rule";

/** Form fields as the merchant types them. All text, so half-typed values are allowed. */
export interface RuleDraft {
  target_group: TargetGroup;
  offer_type: OfferType;
  offer_value: string;
  /** Dollars, for example "2.50". */
  cost_usd: string;
  open: string;
  close: string;
  daily_limit: string;
}

export const DEFAULT_DAILY_LIMIT = 20;
export const DEFAULT_HOURS: OpenHours = { open: "14:00", close: "17:00" };

/**
 * True when an active rule already gives this offer to this group.
 * The console hides such a suggestion, so the merchant cannot approve the same offer twice.
 */
export function isAlreadyActive(s: Suggestion, rules: readonly OfferRule[]): boolean {
  const value = s.offer_value.trim().toLowerCase();
  return rules.some(
    (r) =>
      r.status === "active" &&
      r.target_group === s.target_group &&
      r.offer_type === s.offer_type &&
      r.offer_value.trim().toLowerCase() === value,
  );
}

export function draftFromSuggestion(s: Suggestion, hours: OpenHours | null): RuleDraft {
  const h = hours ?? DEFAULT_HOURS;
  return {
    target_group: s.target_group,
    offer_type: s.offer_type,
    offer_value: s.offer_value,
    cost_usd: "",
    open: h.open,
    close: h.close,
    daily_limit: String(DEFAULT_DAILY_LIMIT),
  };
}

export type DraftCheck = { ok: true; rule: RulesRequest } | { ok: false; field: keyof RuleDraft; error: string };

/** Checks the draft with friendly messages, then with the server's own check. */
export function draftToRequest(merchantId: string, d: RuleDraft): DraftCheck {
  if (!d.offer_value.trim()) return { ok: false, field: "offer_value", error: "Say what the offer is." };
  if (d.offer_type !== "free_item" && !/^\d+$/.test(d.offer_value.trim())) {
    return { ok: false, field: "offer_value", error: "Use a whole number." };
  }
  if (d.offer_type === "discount" && (Number(d.offer_value) < 1 || Number(d.offer_value) > 100)) {
    return { ok: false, field: "offer_value", error: "Use a percent from 1 to 100." };
  }

  const cost = d.cost_usd.trim().replace(/^\$/, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cost)) {
    return { ok: false, field: "cost_usd", error: "Enter your cost in dollars, for example 2.50." };
  }
  if (!d.open || !d.close || d.close <= d.open) {
    return { ok: false, field: "close", error: "The end time must be after the start time." };
  }
  if (!/^\d+$/.test(d.daily_limit.trim()) || Number(d.daily_limit) < 1) {
    return { ok: false, field: "daily_limit", error: "Use a whole number, 1 or more." };
  }

  const body = {
    merchant_id: merchantId,
    target_group: d.target_group,
    offer_type: d.offer_type,
    offer_value: d.offer_value.trim(),
    offer_cost_cents: Math.round(Number(cost) * 100),
    hours: { open: d.open, close: d.close },
    daily_limit: Number(d.daily_limit),
  };
  const check = validateRule(body);
  if (!check.ok) return { ok: false, field: "offer_value", error: check.error };
  return { ok: true, rule: check.rule };
}
