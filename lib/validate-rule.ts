import type { OfferType, RulesRequest, TargetGroup } from "./contract";

const GROUPS: TargetGroup[] = ["lapsed_regular", "new_neighbor", "nearby_slow_hour", "near_milestone"];
const OFFER_TYPES: OfferType[] = ["free_item", "bonus_points", "discount"];
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

export type RuleCheck = { ok: true; rule: RulesRequest } | { ok: false; error: string };

const isInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);

/** Checks a POST /rules body. Returns the first problem found. */
export function validateRule(body: unknown): RuleCheck {
  if (typeof body !== "object" || body === null) return { ok: false, error: "body must be a JSON object" };
  const b = body as Record<string, unknown>;

  if (typeof b.merchant_id !== "string" || !b.merchant_id) return { ok: false, error: "merchant_id is required" };
  if (!GROUPS.includes(b.target_group as TargetGroup))
    return { ok: false, error: `target_group must be one of ${GROUPS.join(", ")}` };
  if (!OFFER_TYPES.includes(b.offer_type as OfferType))
    return { ok: false, error: `offer_type must be one of ${OFFER_TYPES.join(", ")}` };
  if (typeof b.offer_value !== "string" || !b.offer_value.trim())
    return { ok: false, error: "offer_value is required" };
  if (!isInt(b.offer_cost_cents) || b.offer_cost_cents < 0)
    return { ok: false, error: "offer_cost_cents must be a whole number, 0 or more" };
  if (!isInt(b.daily_limit) || b.daily_limit < 0)
    return { ok: false, error: "daily_limit must be a whole number, 0 or more" };

  const h = b.hours as Record<string, unknown> | null | undefined;
  if (typeof h !== "object" || h === null || typeof h.open !== "string" || typeof h.close !== "string")
    return { ok: false, error: "hours must be { open, close }" };
  if (!CLOCK.test(h.open) || !CLOCK.test(h.close))
    return { ok: false, error: "hours must use HH:MM, for example 14:00" };
  if (h.close <= h.open) return { ok: false, error: "hours must close after they open" };

  return {
    ok: true,
    rule: {
      merchant_id: b.merchant_id,
      target_group: b.target_group as TargetGroup,
      offer_type: b.offer_type as OfferType,
      offer_value: b.offer_value.trim(),
      offer_cost_cents: b.offer_cost_cents,
      hours: { open: h.open, close: h.close },
      daily_limit: b.daily_limit,
    },
  };
}
