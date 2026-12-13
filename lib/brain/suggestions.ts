import type { Member, Place, Suggestion, TargetGroup, Visit } from "../contract";
import { GROUP_ASSUMPTIONS, GROUP_PRIORITY, MIN_GROUP_SIZE } from "./assumptions";
import { memberGroups } from "./groups";
import { describeHours, merchantStats, type MerchantStats } from "./stats";

export interface SuggestionInput {
  place: Place;
  members: Member[];
  /** All visits of the members. Any place. */
  visits: Visit[];
  now: Date;
}

/** Text for the merchant. It describes a group. It never names a member. */
export function reasonFor(group: TargetGroup, size: number, stats: MerchantStats): string {
  switch (group) {
    case "lapsed_regular":
      return `${size} regulars came 3 or more times in the last 4 months. They have not visited in 3 weeks.`;
    case "new_neighbor":
      return `${size} members live within a 10-minute walk. They have not visited yet.`;
    case "nearby_slow_hour": {
      const slow = describeHours(stats.slowHours).join(" and ");
      return `${size} nearby members visited before. Your slow hours are ${slow}.`;
    }
    case "near_milestone":
      return `${size} members are one visit away from their fifth or tenth visit.`;
  }
}

/** Group sizes by behavior. Groups under the minimum size are dropped. */
export function computeSuggestions({ place, members, visits, now }: SuggestionInput): Suggestion[] {
  const byMember = new Map<string, Visit[]>();
  for (const v of visits) {
    const list = byMember.get(v.member_id);
    if (list) list.push(v);
    else byMember.set(v.member_id, [v]);
  }
  const stats = merchantStats(
    visits.filter((v) => v.place_id === place.id),
    now,
  );
  const sizes = new Map<TargetGroup, number>();
  for (const member of members) {
    const groups = memberGroups({ member, visits: byMember.get(member.id) ?? [], place, stats, now });
    for (const g of groups) sizes.set(g, (sizes.get(g) ?? 0) + 1);
  }
  const out: Suggestion[] = [];
  for (const [group, size] of sizes) {
    if (size < MIN_GROUP_SIZE) continue;
    const a = GROUP_ASSUMPTIONS[group];
    // Net return = (p_offer - p_no_offer) * average check - p_redeem * offer cost.
    // Both parts are summed over the group.
    const returnCents = Math.round(size * (a.pOffer - a.pNoOffer) * stats.avgCheckCents);
    const costCents = Math.round(size * a.pOffer * a.pRedeem * a.offerCostCents(stats.avgCheckCents));
    out.push({
      target_group: group,
      group_size: size,
      reason: reasonFor(group, size, stats),
      offer_type: a.offerType,
      offer_value: a.offerValue,
      expected_cost_cents: costCents,
      expected_return_cents: returnCents,
      is_estimate: true,
    });
  }
  // Best net return first. Ties go by group priority.
  return out.sort(
    (x, y) =>
      y.expected_return_cents -
        y.expected_cost_cents -
        (x.expected_return_cents - x.expected_cost_cents) ||
      GROUP_PRIORITY[y.target_group] - GROUP_PRIORITY[x.target_group],
  );
}
