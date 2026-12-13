import type { Channel, EventKind, Member, Offer, OfferRule, Partner, Place, TargetGroup, Visit } from "../contract";
import {
  GROUP_PRIORITY,
  LIVE_LIMITS,
  NUDGE_MIN_VALUE_CENTS,
  type NudgeLimits,
  QUIET_END_MIN,
  QUIET_START_MIN,
  RULE_COOLDOWN_DAYS,
} from "./assumptions";
import { memberGroups } from "./groups";
import type { MerchantStats } from "./stats";
import { clockToMinutes, DAY_MS, isPlaceOpen, localParts } from "./time";

export interface DecideInput {
  kind: EventKind;
  valueCents: number;
  member: Member;
  place: Place;
  /** All visits of this member, any place. */
  memberVisits: Visit[];
  /** All offers ever sent to this member. */
  memberOffers: Offer[];
  /** Active rules of this merchant. */
  rules: OfferRule[];
  /** Offers sent today (New York day) for each rule ID, for every member. */
  sentTodayByRule: Record<string, number>;
  stats: MerchantStats;
  now: Date;
  /** From NUDGE_MODE. Without it, the live design rules apply. */
  limits?: NudgeLimits;
  /** The Bilt partner record of this place. A partner always has its points rate to offer. */
  partner?: Partner | null;
}

export interface Decision {
  nudge: boolean;
  /** A short code such as "daily_limit_reached". Shown in EventResponse.reason. */
  reason: string;
  rule: OfferRule | null;
  group: TargetGroup | null;
  channel: Channel | null;
}

/** The rule ID prefix for a Bilt partner points rule. */
export const PARTNER_RULE_PREFIX = "pts_";

/**
 * The rule behind a text at a Bilt partner with no merchant rule: "Earn 4x Bilt points".
 * It is paused, so the merchant console never lists it as an active merchant rule.
 * An offer row needs a rule ID, so the server saves this rule before it saves the offer.
 */
export function partnerRule(partner: Partner, createdAt: string): OfferRule {
  return {
    id: PARTNER_RULE_PREFIX + partner.place_id,
    merchant_id: partner.place_id,
    target_group: "nearby_slow_hour",
    offer_type: "bonus_points",
    offer_value: `${partner.bilt_points_rate}x`,
    offer_cost_cents: 0,
    hours: { open: "00:00", close: "23:59" },
    daily_limit: 0,
    status: "paused",
    created_at: createdAt,
  };
}

const NO: Omit<Decision, "reason"> = { nudge: false, rule: null, group: null, channel: null };

export function isQuietHours(now: Date): boolean {
  const m = localParts(now).minutes;
  return m >= QUIET_START_MIN || m < QUIET_END_MIN;
}

// The order of failure reasons. A later reason means the rule got further.
const REASON_RANK = [
  "no_active_rule",
  "outside_rule_hours",
  "place_closed",
  "not_in_target_group",
  "rule_cooldown",
  "daily_limit_reached",
] as const;

/**
 * Decide one nudge. Pure code, no database and no clock.
 * Rules come before models: every check here is a plain rule. docs/DESIGN.md.
 */
export function decideNudge(i: DecideInput): Decision {
  if (i.kind === "visited") return { ...NO, reason: "visit_recorded" };
  // Every Bilt partner qualifies, 1x included. The value floor is for other places.
  if (!i.partner && i.valueCents < NUDGE_MIN_VALUE_CENTS) return { ...NO, reason: "value_too_low" };
  const limits = i.limits ?? LIVE_LIMITS;
  if (limits.quietHours && isQuietHours(i.now)) return { ...NO, reason: "quiet_hours" };

  const since = i.now.getTime() - limits.windowMs;
  const recent = i.memberOffers.filter((o) => new Date(o.sent_at).getTime() >= since).length;
  if (recent >= limits.maxNudges) return { ...NO, reason: "member_limit_reached" };

  const channel: Channel = i.member.opted_in_texts && i.member.phone ? "photon_text" : "in_app";
  const cooldown = i.now.getTime() - RULE_COOLDOWN_DAYS * DAY_MS;
  const inCooldown = (ruleId: string) =>
    limits.ruleLimits && i.memberOffers.some((o) => o.rule_id === ruleId && new Date(o.sent_at).getTime() >= cooldown);

  // No merchant rule passes: a Bilt partner still offers its points rate.
  const partnerFallback = (reason: string): Decision => {
    if (!i.partner) return { ...NO, reason };
    if (!isPlaceOpen(i.place.hours, i.now)) return { ...NO, reason: "place_closed" };
    const rule = partnerRule(i.partner, i.now.toISOString());
    if (inCooldown(rule.id)) return { ...NO, reason: "rule_cooldown" };
    return { nudge: true, reason: "nudged", rule, group: null, channel };
  };

  if (i.rules.length === 0) return partnerFallback("no_active_rule");

  const nowMin = localParts(i.now).minutes;
  const ruleSorted = [...i.rules].sort((a, b) => GROUP_PRIORITY[b.target_group] - GROUP_PRIORITY[a.target_group]);
  const groups = memberGroups({
    member: i.member,
    visits: i.memberVisits,
    place: i.place,
    stats: i.stats,
    now: i.now,
  });
  const hour = localParts(i.now).hour;

  let best: (typeof REASON_RANK)[number] = "no_active_rule";
  const fail = (r: (typeof REASON_RANK)[number]) => {
    if (REASON_RANK.indexOf(r) > REASON_RANK.indexOf(best)) best = r;
  };

  for (const rule of ruleSorted) {
    const open = clockToMinutes(rule.hours.open);
    const close = clockToMinutes(rule.hours.close);
    const inWindow = close > open ? nowMin >= open && nowMin < close : nowMin >= open || nowMin < close;
    if (!inWindow) {
      fail("outside_rule_hours");
      continue;
    }
    if (!isPlaceOpen(i.place.hours, i.now)) {
      fail("place_closed");
      continue;
    }
    if (!groups.includes(rule.target_group)) {
      fail("not_in_target_group");
      continue;
    }
    // A slow-hour rule only fires in an hour that is really slow for the merchant.
    if (rule.target_group === "nearby_slow_hour" && !i.stats.slowHours.includes(hour)) {
      fail("not_in_target_group");
      continue;
    }
    if (inCooldown(rule.id)) {
      fail("rule_cooldown");
      continue;
    }
    if (limits.ruleLimits && (i.sentTodayByRule[rule.id] ?? 0) >= rule.daily_limit) {
      fail("daily_limit_reached");
      continue;
    }
    return { nudge: true, reason: "nudged", rule, group: rule.target_group, channel };
  }
  return partnerFallback(best);
}
