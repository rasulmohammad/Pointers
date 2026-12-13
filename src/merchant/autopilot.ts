// Autopilot: the agent starts, raises and stops reward boosts by itself, inside limits the merchant sets once.
// Pure: it replays the day hour by hour, so the same limits and hour give the same log.
// Messages to members carry a group count only. No member is named or located.

import type { OfferType, RulesRequest } from "../../lib/contract";
import { checkHour, clock, hourText, NEARBY_GROUP_SIZE, pct, POINT_COST_CENTS, usd } from "./agent";
import { stockLevels, type Boosts, type InventoryItem } from "./live-data";
import type { HourTraffic } from "./traffic";

export interface AutopilotLimits {
  /** Most the boosts may cost in one day, in cents. */
  budgetCents: number;
  /** Highest bonus points the agent may offer. */
  maxPoints: number;
  /** Hours the agent may run boosts: from `open` to `close`, New York time. */
  open: number;
  close: number;
  /** True: the agent may give away stock that spoils soon. */
  allowFreeItems: boolean;
}

export const DEFAULT_LIMITS: AutopilotLimits = { budgetCents: 6000, maxPoints: 600, open: 14, close: 18, allowFreeItems: true };

/** One step on the reward ladder. */
export interface BoostLevel {
  offer_type: OfferType;
  offer_value: string;
  /** What one redemption costs the merchant, in cents. */
  cost_cents: number;
  /** Extra visits this level brings in one hour. An estimate. */
  visits_per_hour: number;
  /** "200 bonus points", "a free burrata starter". */
  label: string;
}

export type LogKind = "start" | "raise" | "hold" | "stop" | "lesson";

export interface LogEntry {
  hour: number;
  kind: LogKind;
  text: string;
}

export interface AgentMessage {
  id: string;
  hour: number;
  audience: "members" | "owner";
  /** Members who get the text. A group count, never a list. */
  recipients: number;
  text: string;
}

export interface ActiveBoost {
  level: number;
  offer: BoostLevel;
  startedHour: number;
}

export interface AutopilotDay {
  active: ActiveBoost | null;
  spentCents: number;
  extraVisits: number;
  boosts: Boosts;
  log: LogEntry[];
  messages: AgentMessage[];
  /** The ladder step to start at next time. The agent's lesson from today. */
  nextStartLevel: number;
}

export interface AutopilotInput {
  merchantName: string;
  traffic: HourTraffic[];
  inventory: InventoryItem[];
  limits: AutopilotLimits;
  /** The hour shown on screen. The agent has checked every hour up to and including this one. */
  now: number;
  /** The ladder step to start at. */
  startLevel?: number;
  /** The hour the owner replied UNDO. No boost runs from then on. */
  undoHour?: number | null;
}

const POINT_STEPS = [200, 400, 600];
const VISITS_BY_STEP = [3, 5, 7];

/** The reward ladder inside the limits: 200 and 400 points, then a free item from stock that spoils, then 600 points. */
export function ladder(limits: AutopilotLimits, inventory: InventoryItem[], traffic: HourTraffic[], hour: number): BoostLevel[] {
  const levels: BoostLevel[] = POINT_STEPS.filter((p) => p <= limits.maxPoints).map((p, i) => ({
    offer_type: "bonus_points",
    offer_value: String(p),
    cost_cents: p * POINT_COST_CENTS,
    visits_per_hour: VISITS_BY_STEP[i],
    label: `${p} bonus points`,
  }));
  if (limits.allowFreeItems) {
    const spoiling = stockLevels(inventory, traffic, hour)
      .filter((s) => s.status === "high" && s.item.use_by_days <= 1)
      .sort((a, b) => b.wasteRiskCents - a.wasteRiskCents)[0];
    if (spoiling) {
      levels.splice(Math.min(2, levels.length), 0, {
        offer_type: "free_item",
        offer_value: spoiling.item.offer_name,
        cost_cents: spoiling.item.unit_cost_cents,
        visits_per_hour: 6,
        label: `a ${spoiling.item.offer_name.toLowerCase()}`,
      });
    }
  }
  return levels;
}

/** The offer rule for a boost, for the console's list of active offers. */
export function boostRule(merchantId: string, boost: ActiveBoost, limits: AutopilotLimits): RulesRequest {
  return {
    merchant_id: merchantId,
    target_group: "nearby_slow_hour",
    offer_type: boost.offer.offer_type,
    offer_value: boost.offer.offer_value,
    offer_cost_cents: boost.offer.cost_cents,
    hours: { open: clock(boost.startedHour), close: clock(limits.close) },
    daily_limit: 20,
  };
}

export function runAutopilot(input: AutopilotInput): AutopilotDay {
  const { merchantName, traffic, inventory, limits, now, startLevel = 0, undoHour = null } = input;
  const day: AutopilotDay = {
    active: null,
    spentCents: 0,
    extraVisits: 0,
    boosts: {},
    log: [],
    messages: [],
    nextStartLevel: startLevel,
  };
  const first = Math.min(...traffic.map((t) => t.hour));
  const say = (hour: number, kind: LogKind, text: string) =>
    day.log.push({ hour, kind, text: text.charAt(0).toUpperCase() + text.slice(1) });
  const tell = (hour: number, audience: AgentMessage["audience"], text: string) =>
    day.messages.push({
      id: `${audience}-${hour}-${day.messages.length}`,
      hour,
      audience,
      recipients: audience === "members" ? NEARBY_GROUP_SIZE : 1,
      text,
    });
  const until = hourText(limits.close);

  const stop = (hour: number, reason: string, lesson: { level: number; text: string } | null) => {
    const a = day.active;
    if (!a) return;
    say(hour, "stop", `${a.offer.label}. ${reason}`);
    tell(
      hour,
      "owner",
      `Pointers agent: I stopped ${a.offer.label}. ${reason} Spent ${usd(day.spentCents)} of ${usd(limits.budgetCents)} today, about ${day.extraVisits} extra visits.`,
    );
    if (lesson) {
      day.nextStartLevel = lesson.level;
      say(hour, "lesson", lesson.text);
    }
    day.active = null;
  };

  for (let hour = first + 1; hour <= now; hour++) {
    // 1. Count what the boost did in the hour that just ended.
    if (day.active) {
      const extra = day.active.offer.visits_per_hour;
      day.boosts[hour - 1] = extra;
      day.extraVisits += extra;
      day.spentCents += extra * day.active.offer.cost_cents;
    }

    const check = checkHour(traffic, hour, day.boosts);
    const inHours = check.open && hour >= limits.open && hour < limits.close;
    const steps = ladder(limits, inventory, traffic, hour);
    const left = limits.budgetCents - day.spentCents;
    const hourCost = (l: BoostLevel) => l.visits_per_hour * l.cost_cents;
    const last = check.pace.lastHour;
    const lastText = last ? `Last hour: ${last.visits} visits, usually ${last.usual}.` : "";

    if (undoHour !== null && hour >= undoHour) {
      if (day.active) stop(hour, "You replied UNDO.", null);
      continue;
    }

    if (day.active) {
      const a = day.active;
      if (!inHours) {
        const stillSlow = check.slowNow;
        stop(
          hour,
          `Your autopilot hours end at ${until}.`,
          stillSlow
            ? { level: Math.min(a.level + 1, steps.length - 1), text: `Visits stayed low with ${a.offer.label}. Next slow day it starts one step higher.` }
            : { level: a.level, text: `${a.offer.label} brought visits back. Next slow day it starts there.` },
        );
      } else if (left < hourCost(a.offer)) {
        stop(hour, `Another hour would go over your ${usd(limits.budgetCents)} daily budget.`, null);
      } else if (!check.slowNow) {
        stop(hour, `Visits are back near usual. ${lastText} No reward for people who come anyway.`, {
          level: a.level,
          text: `${a.offer.label} brought visits back. Next slow day it starts there.`,
        });
      } else if (check.lastGap <= -0.25 && a.level < steps.length - 1 && left >= hourCost(steps[a.level + 1])) {
        const next = steps[a.level + 1];
        say(hour, "raise", `${a.offer.label} to ${next.label}. ${lastText} Still ${pct(check.lastGap)} below.`);
        tell(hour, "members", `${merchantName}: now ${next.label} for Bilt members until ${until}. A short walk from you.`);
        tell(hour, "owner", `Pointers agent: still slow (${pct(check.lastGap)} below usual). I raised your reward to ${next.label} until ${until}. Reply UNDO to stop.`);
        day.active = { level: a.level + 1, offer: next, startedHour: hour };
      } else {
        say(hour, "hold", `${a.offer.label}. ${lastText} ${check.lastGap >= 0 ? "Visits are back to usual." : "Visits are picking up."}`);
      }
      continue;
    }

    if (inHours && check.slowNow && steps.length > 0) {
      const level = Math.min(day.nextStartLevel, steps.length - 1);
      const offer = steps[level];
      if (left >= hourCost(offer)) {
        const why =
          check.lastGap <= -0.25
            ? `Visits are ${pct(check.lastGap)} below usual`
            : `${hourText(hour)} is one of your slowest hours`;
        say(hour, "start", `${offer.label} until ${until}. ${why}. ${lastText}`);
        tell(hour, "members", `${merchantName}: ${offer.label} for Bilt members until ${until}. A short walk from you.`);
        tell(
          hour,
          "owner",
          `Pointers agent: ${why}. I started ${offer.label} until ${until}, capped at ${usd(limits.budgetCents)} today. Reply UNDO to stop.`,
        );
        day.active = { level, offer, startedHour: hour };
      }
    }
  }
  return day;
}
