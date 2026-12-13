import type { Channel, EventKind, Member, Offer, OfferRule, Place, TargetGroup, Visit } from "../contract";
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
}

export interface Decision {
  nudge: boolean;
  /** A short code such as "daily_limit_reached". Shown in EventResponse.reason. */
  reason: string;
  rule: OfferRule | null;
  group: TargetGroup | null;
  channel: Channel | null;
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
  if (i.valueCents < NUDGE_MIN_VALUE_CENTS) return { ...NO, reason: "value_too_low" };
  const limits = i.limits ?? LIVE_LIMITS;
  if (limits.quietHours && isQuietHours(i.now)) return { ...NO, reason: "quiet_hours" };

  const since = i.now.getTime() - limits.windowMs;
  const recent = i.memberOffers.filter((o) => new Date(o.sent_at).getTime() >= since).length;
  if (recent >= limits.maxNudges) return { ...NO, reason: "member_limit_reached" };

  if (i.rules.length === 0) return { ...NO, reason: "no_active_rule" };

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
    const cooldown = i.now.getTime() - RULE_COOLDOWN_DAYS * DAY_MS;
    const repeated = i.memberOffers.some((o) => o.rule_id === rule.id && new Date(o.sent_at).getTime() >= cooldown);
    if (limits.ruleLimits && repeated) {
      fail("rule_cooldown");
      continue;
    }
    if (limits.ruleLimits && (i.sentTodayByRule[rule.id] ?? 0) >= rule.daily_limit) {
      fail("daily_limit_reached");
      continue;
    }
    const channel: Channel = i.member.opted_in_texts && i.member.phone ? "photon_text" : "in_app";
    return { nudge: true, reason: "nudged", rule, group: rule.target_group, channel };
  }
  return { ...NO, reason: best };
}
