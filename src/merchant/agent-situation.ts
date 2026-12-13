// Turns the autopilot's view of one hour into the JSON the AI agent reads.
// Counts and totals only: no member data.

import type { Situation } from "../../lib/merchant/agent-ai";
import { hourText } from "./agent";
import type { HourContext, LogEntry } from "./autopilot";

const dollars = (cents: number) => Math.round(cents) / 100;

const BY: Record<LogEntry["by"], string> = {
  ai: "AI agent",
  "recorded-ai": "AI agent (recorded)",
  rules: "rules",
  "rules-fallback": "rules (AI move refused)",
};

export function situationFor(ctx: HourContext): Situation {
  const last = ctx.check.pace.lastHour;
  return {
    restaurant: ctx.merchantName,
    hour: hourText(ctx.hour),
    autopilotEnds: hourText(ctx.limits.close),
    lastHour: last ? { visits: last.visits, usual: last.usual } : null,
    todaySoFar: { visits: ctx.check.pace.visitsSoFar, usual: ctx.check.pace.usualVisitsSoFar },
    lastHourGapPct: Math.round(ctx.check.lastGap * 100),
    slowHourNow: ctx.check.slowNow,
    nextHoursUsualVisits: ctx.ahead.map((t) => ({ hour: hourText(t.hour), usual: t.expected_visits })),
    budget: {
      limitDollars: dollars(ctx.limits.budgetCents),
      spentDollars: dollars(ctx.spentCents),
      leftDollars: dollars(ctx.leftCents),
    },
    pointLimit: ctx.limits.maxPoints,
    running: ctx.active
      ? {
          reward: ctx.active.offer.label,
          menuIndex: ctx.activeIndex,
          since: hourText(ctx.active.startedHour),
          groups: ctx.active.audience,
        }
      : null,
    menu: ctx.menu.map((m, index) => ({
      index,
      reward: m.offer_type === "free_item" ? m.offer_value : m.label,
      costPerRedemptionDollars: dollars(m.cost_cents),
      extraVisitsPerHourFromRegulars: m.visits_per_hour,
    })),
    groups: ctx.audiences.map((a) => ({
      id: a.group,
      label: a.label,
      optedInPastCustomers: a.optedIn,
      responseVsRegulars: a.response,
    })),
    spoilingTonight: ctx.spoiling.map((s) => ({ item: s.name, wasteRiskDollars: dollars(s.wasteRiskCents) })),
    earlierToday: ctx.recent.map((l) => `${hourText(l.hour)} ${l.kind} by ${BY[l.by]}: ${l.text}${l.note ? ` (${l.note})` : ""}`),
  };
}
