// The merchant agent. It watches today's traffic, sales and stock, and proposes actions.
// Rules-based and pure: the same input gives the same alerts. The merchant approves each action.
// Groups and totals only. No alert names or locates a member.

import type { OfferRule, RulesRequest, TargetGroup } from "../../lib/contract";
import { validateRule } from "../../lib/validate-rule";
import {
  AVERAGE_CHECK_CENTS,
  salesSnapshot,
  stockLevels,
  type Boosts,
  type InventoryItem,
  type SalesSnapshot,
  type StockLevel,
} from "./live-data";
import { slowHours, type HourTraffic } from "./traffic";

export type AlertKind = "move_stock" | "boost_points" | "pause_busy" | "low_stock";

export interface AgentProposal {
  rule: RulesRequest;
  /** Members the offer is likely to bring in today. */
  expected_visits: number;
  expected_cost_cents: number;
  expected_return_cents: number;
}

export interface AgentAlert {
  id: string;
  kind: AlertKind;
  tone: "action" | "warning" | "info";
  title: string;
  /** Why the agent says this. One fact for each line. */
  facts: string[];
  /** A new offer rule for the merchant to approve. */
  proposal?: AgentProposal;
  /** Active rules the agent suggests to pause. */
  pause_rule_ids?: string[];
}

export interface AgentInput {
  merchantId: string;
  /** The usual visits by hour (the Today forecast). */
  traffic: HourTraffic[];
  /** The hour of the day to check, New York time. */
  now: number;
  inventory: InventoryItem[];
  rules: OfferRule[];
  /** Extra visits from boosts the autopilot ran earlier today. */
  boosts?: Boosts;
}

export interface AgentReport {
  summary: string;
  pace: SalesSnapshot;
  stock: StockLevel[];
  alerts: AgentAlert[];
}

/** Members in the "nearby in your slow hours" group (lib/fakes suggestions). */
export const NEARBY_GROUP_SIZE = 31;
/** Share of the group an offer brings in. An estimate, from one place in the code. */
export const RESPONSE_RATE = 0.25;
/** What one Bilt point costs the merchant, in cents. */
export const POINT_COST_CENTS = 1;
const BOOST_POINTS = 400;

export const clock = (h: number) => `${String(Math.min(23, h)).padStart(2, "0")}:00`;
export const pct = (n: number) => `${Math.round(Math.abs(n) * 100)}%`;
export const usd = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
export const hourText = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "am" : "pm"}`;

/** The slow run that starts at `now`, from the usual traffic. At least 2 hours, ends at close. */
export function slowWindow(traffic: HourTraffic[], now: number): { open: number; close: number } {
  const slow = slowHours(traffic);
  const last = Math.max(...traffic.map((t) => t.hour)) + 1;
  let end = now + 1;
  while (end < last && slow.has(end)) end++;
  return { open: now, close: Math.min(last, Math.max(end, now + 2)) };
}

export interface HourCheck {
  pace: SalesSnapshot;
  /** Last hour against usual: -0.36 means 36% below. */
  lastGap: number;
  /** Today so far against usual. */
  dayGap: number;
  slowNow: boolean;
  open: boolean;
}

/** How the hour `now` looks: slow or not, and how far below usual. */
export function checkHour(traffic: HourTraffic[], now: number, boosts: Boosts = {}): HourCheck {
  const pace = salesSnapshot(traffic, now, boosts);
  const first = Math.min(...traffic.map((t) => t.hour));
  const close = Math.max(...traffic.map((t) => t.hour)) + 1;
  const last = pace.lastHour;
  const lastGap = last && last.usual > 0 ? (last.visits - last.usual) / last.usual : 0;
  const dayGap = pace.usualVisitsSoFar > 0 ? (pace.visitsSoFar - pace.usualVisitsSoFar) / pace.usualVisitsSoFar : 0;
  return {
    pace,
    lastGap,
    dayGap,
    slowNow: slowHours(traffic).has(now) || lastGap <= -0.25,
    open: now > first && now < close,
  };
}

function hasActive(rules: OfferRule[], group: TargetGroup, type: OfferRule["offer_type"], now: number): boolean {
  const at = clock(now);
  return rules.some(
    (r) => r.status === "active" && r.target_group === group && r.offer_type === type && r.hours.open <= at && at < r.hours.close,
  );
}

function proposal(rule: RulesRequest): AgentProposal | undefined {
  const check = validateRule(rule);
  if (!check.ok) return undefined;
  const visits = Math.min(rule.daily_limit, Math.round(NEARBY_GROUP_SIZE * RESPONSE_RATE));
  return {
    rule: check.rule,
    expected_visits: visits,
    expected_cost_cents: visits * rule.offer_cost_cents,
    expected_return_cents: visits * AVERAGE_CHECK_CENTS,
  };
}

export function runAgent(input: AgentInput): AgentReport {
  const { merchantId, traffic, now, inventory, rules, boosts = {} } = input;
  const { pace, lastGap, dayGap, slowNow } = checkHour(traffic, now, boosts);
  const stock = stockLevels(inventory, traffic, now, boosts);
  const alerts: AgentAlert[] = [];

  const open = Math.min(...traffic.map((t) => t.hour));
  const close = Math.max(...traffic.map((t) => t.hour)) + 1;
  if (now <= open || now >= close) {
    return { summary: now <= open ? "You open soon. The agent starts at the first hour of sales." : "Closed for the day.", pace, stock, alerts };
  }

  const usualNow = traffic.find((t) => t.hour === now)?.expected_visits ?? 0;
  const last = pace.lastHour;
  const win = slowWindow(traffic, now);
  const hours = { open: clock(win.open), close: clock(win.close) };
  const windowText = `${hourText(win.open)} to ${hourText(win.close)}`;
  const lastFact = last
    ? `Last hour: ${last.visits} visits. You usually get ${last.usual}${lastGap < 0 ? ` (${pct(lastGap)} below)` : ""}.`
    : null;

  if (slowNow) {
    // 1. Move stock that will spoil: a free item made from it.
    const spoiling = stock
      .filter((s) => s.status === "high" && s.item.use_by_days <= 2)
      .sort((a, b) => b.surplus * b.item.unit_cost_cents - a.surplus * a.item.unit_cost_cents)[0];
    if (spoiling && !hasActive(rules, "nearby_slow_hour", "free_item", now)) {
      const p = proposal({
        merchant_id: merchantId,
        target_group: "nearby_slow_hour",
        offer_type: "free_item",
        offer_value: spoiling.item.offer_name,
        offer_cost_cents: spoiling.item.unit_cost_cents,
        hours,
        daily_limit: Math.max(1, Math.min(20, spoiling.surplus)),
      });
      if (p) {
        const spoilText =
          spoiling.item.use_by_days <= 1
            ? `It spoils tonight: about ${usd(spoiling.wasteRiskCents)} goes in the bin.`
            : "It must sell by tomorrow.";
        alerts.push({
          id: `move-${spoiling.item.id}-${now}`,
          kind: "move_stock",
          tone: "action",
          title: `Slow hour and too much ${spoiling.item.name.toLowerCase()}. Offer a ${spoiling.item.offer_name.toLowerCase()}?`,
          facts: [
            ...(lastFact ? [lastFact] : []),
            `${spoiling.onHand} ${spoiling.item.unit} of ${spoiling.item.name.toLowerCase()} left. You need about ${spoiling.needRestOfDay} until close. ${spoilText}`,
            `${NEARBY_GROUP_SIZE} Bilt members often walk past from ${windowText}.`,
          ],
          proposal: p,
        });
      }
    }

    // 2. Boost Bilt points for the slow window.
    if (!hasActive(rules, "nearby_slow_hour", "bonus_points", now)) {
      const p = proposal({
        merchant_id: merchantId,
        target_group: "nearby_slow_hour",
        offer_type: "bonus_points",
        offer_value: String(BOOST_POINTS),
        offer_cost_cents: BOOST_POINTS * POINT_COST_CENTS,
        hours,
        daily_limit: 15,
      });
      if (p) {
        alerts.push({
          id: `boost-${now}`,
          kind: "boost_points",
          tone: "action",
          title: `Traffic is low. Raise the reward to ${BOOST_POINTS} bonus points until ${hourText(win.close)}?`,
          facts: [
            ...(lastFact ? [lastFact] : []),
            `Today is ${pct(dayGap)} ${dayGap < 0 ? "behind" : "ahead of"} your usual pace: ${usd(pace.salesCents)} so far, usually ${usd(pace.usualSalesCents)}.`,
            "Members see the higher reward on the Pointers map and in a text, only while you are slow.",
          ],
          proposal: p,
        });
      }
    }
  } else {
    // 3. Busy: pause offers that would bring more people than you can seat.
    const running = rules.filter((r) => r.status === "active" && r.hours.open <= clock(now) && clock(now) < r.hours.close);
    if (running.length > 0 && lastGap > -0.2) {
      alerts.push({
        id: `pause-${now}`,
        kind: "pause_busy",
        tone: "warning",
        title: `You are busy. Pause ${running.length === 1 ? "your offer" : `${running.length} offers`} for this hour?`,
        facts: [
          ...(lastFact ? [lastFact] : []),
          `This hour usually brings ${usualNow} visits. Offers now give away rewards to people who come anyway.`,
        ],
        pause_rule_ids: running.map((r) => r.id),
      });
    }
  }

  // 4. Low stock: tell the merchant, and keep it out of offers.
  for (const s of stock.filter((x) => x.status === "low")) {
    alerts.push({
      id: `low-${s.item.id}-${now}`,
      kind: "low_stock",
      tone: "info",
      title: `${s.item.name} runs out before close.`,
      facts: [`${s.onHand} ${s.item.unit} left. You usually need ${s.needRestOfDay} until close. The agent keeps it out of offers.`],
    });
  }

  const summary = slowNow
    ? `Slow stretch now: ${windowText}. Visits are ${pct(lastGap < 0 ? lastGap : dayGap)} below usual.`
    : dayGap < -0.1
      ? `Busy hour, but the day is ${pct(dayGap)} behind your usual pace.`
      : "You are on pace. No boost needed right now.";

  return { summary, pace, stock, alerts };
}
