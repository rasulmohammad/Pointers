// Autopilot: an agent starts, raises, lowers and stops reward boosts by itself, inside limits the merchant sets once.
// Each hour has three parts:
//   1. the situation (hourContext): what the agent sees
//   2. the move: from the AI agent (Gemini, through /api/autopilot) or from the rules below
//   3. the guardrail (checkMove) and the simulation (apply): a move that breaks a limit never runs
// Pure: the same input and AI moves give the same day.
// Messages to members go to past-customer groups only, as a count. No member is named or located.

import type { OfferType, RulesRequest, TargetGroup } from "../../lib/contract";
import { checkHour, clock, hourText, pct, POINT_COST_CENTS, usd, type HourCheck } from "./agent";
import { stockLevels, type Boosts, type InventoryItem } from "./live-data";
import { longestSlowWindow, type HourTraffic } from "./traffic";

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

/** Limits that fit a restaurant: its own longest slow stretch, or the defaults. */
export function limitsForTraffic(traffic: HourTraffic[]): AutopilotLimits {
  const slow = longestSlowWindow(traffic);
  if (!slow) return DEFAULT_LIMITS;
  const open = Number(slow.open.slice(0, 2));
  const close = slow.close === "23:59" ? 24 : Number(slow.close.slice(0, 2));
  return { ...DEFAULT_LIMITS, open, close: Math.max(open + 1, close) };
}

/** Play the afternoon: from an hour before the autopilot hours to an hour after them, inside opening hours. */
export function playRange(traffic: HourTraffic[], limits: AutopilotLimits): { from: number; to: number } {
  const open = Math.min(...traffic.map((t) => t.hour));
  const close = Math.max(...traffic.map((t) => t.hour)) + 1;
  return { from: Math.max(open + 1, limits.open - 1), to: Math.min(close - 1, limits.close + 1) };
}

/** One reward the agent may offer. */
export interface BoostLevel {
  offer_type: OfferType;
  offer_value: string;
  /** What one redemption costs the merchant, in cents. */
  cost_cents: number;
  /** Extra visits this reward brings in one hour from regulars nearby. An estimate. */
  visits_per_hour: number;
  /** "200 bonus points", "a free burrata starter". */
  label: string;
}

/** Past-customer groups. Never new_neighbor: the autopilot texts only people who came before. */
export type PastGroup = Exclude<TargetGroup, "new_neighbor">;

export interface Audience {
  group: PastGroup;
  label: string;
  /** Past customers in this group who opted in to texts. Simulated. */
  optedIn: number;
  /** How well this group answers a reward, against regulars nearby (1). An estimate. */
  response: number;
}

/** Simulated past customers of the demo restaurant, by group. Counts only. */
export const PAST_CUSTOMERS: Audience[] = [
  { group: "nearby_slow_hour", label: "regulars nearby", optedIn: 31, response: 1 },
  { group: "lapsed_regular", label: "lapsed regulars", optedIn: 12, response: 1.3 },
  { group: "near_milestone", label: "one visit from a reward", optedIn: 6, response: 1.6 },
];
const BASE_GROUP = PAST_CUSTOMERS[0];
const DEFAULT_AUDIENCE: PastGroup[] = [BASE_GROUP.group];

export type LogKind = "start" | "raise" | "lower" | "hold" | "stop" | "wait" | "lesson";
/** Who chose the move. "rules-fallback": the AI move failed a check or did not come. */
export type DecidedBy = "ai" | "recorded-ai" | "rules" | "rules-fallback";

export interface LogEntry {
  hour: number;
  kind: LogKind;
  text: string;
  by: DecidedBy;
  /** The AI agent's reason, or why its move was refused. */
  note?: string;
}

export interface AgentMessage {
  id: string;
  hour: number;
  audience: "members" | "owner";
  /** Members who get the text. A group count, never a list. */
  recipients: number;
  /** For members: the group labels, such as "lapsed regulars". */
  groups: string[];
  text: string;
}

export interface ActiveBoost {
  offer: BoostLevel;
  audience: PastGroup[];
  startedHour: number;
}

export interface AutopilotDay {
  active: ActiveBoost | null;
  spentCents: number;
  extraVisits: number;
  boosts: Boosts;
  log: LogEntry[];
  messages: AgentMessage[];
  /** The menu step to start at next time. The rules' lesson from today. */
  nextStartLevel: number;
}

/** A move for one hour. The AI agent and the rules both make these. */
export type MoveAction = "start" | "raise" | "lower" | "hold" | "stop" | "wait";
export interface AgentMove {
  action: MoveAction;
  /** Index in the hour's menu. For start, raise and lower. */
  offer?: number;
  /** Past-customer groups to text. For start, raise and lower. */
  audience?: PastGroup[];
  /** The text to members. Must name the reward and the end time. */
  memberText?: string;
  /** The text to the owner. */
  ownerText?: string;
  /** One line: why. */
  reason?: string;
}

/** An AI move for one hour, as the console stores it. */
export interface AiMove extends AgentMove {
  by: "ai" | "recorded-ai";
  /** Set when the AI agent gave no move this hour (timeout, rate limit, no answer). The rules decide. */
  error?: string;
}

export interface AutopilotInput {
  merchantName: string;
  traffic: HourTraffic[];
  inventory: InventoryItem[];
  limits: AutopilotLimits;
  /** The hour shown on screen. The agent has checked every hour up to and including this one. */
  now: number;
  /** The menu step the rules start at. */
  startLevel?: number;
  /** The hour the owner replied UNDO. No boost runs from then on. */
  undoHour?: number | null;
  /** AI moves by hour. An hour with no move, or a move that fails a check, uses the rules. */
  aiMoves?: Record<number, AiMove | undefined>;
}

/** What the agent sees at the start of one hour. */
export interface HourContext {
  merchantName: string;
  hour: number;
  check: HourCheck;
  inHours: boolean;
  /** The rewards the agent may offer this hour, inside the limits. */
  menu: BoostLevel[];
  audiences: Audience[];
  active: ActiveBoost | null;
  /** The active reward's place on the menu, or -1. */
  activeIndex: number;
  spentCents: number;
  leftCents: number;
  /** True after a stop for budget: no new reward today. */
  budgetDone: boolean;
  extraVisits: number;
  limits: AutopilotLimits;
  /** Stock that spoils tonight, highest waste risk first. */
  spoiling: { name: string; wasteRiskCents: number }[];
  /** The last few log lines, oldest first. */
  recent: LogEntry[];
  /** Usual visits for the next hours. */
  ahead: HourTraffic[];
}

const POINT_STEPS = [200, 400, 600];
const VISITS_BY_STEP = [3, 5, 7];

/** The rewards inside the limits: 200 and 400 points, a free item from stock that spoils, then 600 points. */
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

/** Texted past customers who opted in, for these groups. */
export function recipientsFor(audience: PastGroup[]): number {
  return PAST_CUSTOMERS.filter((a) => audience.includes(a.group)).reduce((n, a) => n + a.optedIn, 0);
}

/** Extra visits in one hour for a reward and audience. An estimate: regulars nearby give the reward's base number. */
export function visitsFor(offer: BoostLevel, audience: PastGroup[]): number {
  const pull = PAST_CUSTOMERS.filter((a) => audience.includes(a.group)).reduce((n, a) => n + a.optedIn * a.response, 0);
  return Math.max(0, Math.round((offer.visits_per_hour * pull) / BASE_GROUP.optedIn));
}

const hourCost = (offer: BoostLevel, audience: PastGroup[]) => visitsFor(offer, audience) * offer.cost_cents;

/** The offer rule for a boost, for the console's list of active offers. */
export function boostRule(merchantId: string, boost: ActiveBoost, limits: AutopilotLimits): RulesRequest {
  return {
    merchant_id: merchantId,
    target_group: boost.audience[0] ?? "nearby_slow_hour",
    offer_type: boost.offer.offer_type,
    offer_value: boost.offer.offer_value,
    offer_cost_cents: boost.offer.cost_cents,
    hours: { open: clock(boost.startedHour), close: clock(limits.close) },
    daily_limit: 20,
  };
}

const MAX_MEMBER_TEXT = 200;
const MAX_OWNER_TEXT = 280;
const MAX_REASON = 200;

function cleanText(text: unknown, max: number): string | null {
  if (typeof text !== "string") return null;
  const t = text.replace(/\s+/g, " ").trim();
  if (!t || t.length > max) return null;
  if (/https?:|www\.|<|>/i.test(t)) return null;
  if (/\p{Extended_Pictographic}/u.test(t)) return null;
  return t;
}

/** A member text must name the reward and the end time, and say nothing about opt-out (the sender adds that). */
function memberTextOk(text: string, offer: BoostLevel, until: string, merchantName: string): boolean {
  const low = text.toLowerCase();
  // Members must see who texts them: the restaurant name is required.
  if (!low.includes(merchantName.toLowerCase())) return false;
  if (/\b(stop|unsubscribe)\b/i.test(text)) return false;
  const reward = offer.offer_type === "free_item" ? offer.offer_value.replace(/^free\s+/i, "").toLowerCase() : offer.offer_value;
  return low.includes(reward.toLowerCase()) && low.includes(until.toLowerCase());
}

export type CheckResult = { ok: true; move: AgentMove } | { ok: false; problem: string };

/**
 * The guardrail. Checks a move against the owner's limits and the current state.
 * Broken wording is not fatal: the template text is used instead. A broken action, reward or audience is.
 */
export function checkMove(raw: unknown, ctx: HourContext): CheckResult {
  if (!raw || typeof raw !== "object") return { ok: false, problem: "no move" };
  const m = raw as Record<string, unknown>;
  const actions: MoveAction[] = ["start", "raise", "lower", "hold", "stop", "wait"];
  const action = m.action as MoveAction;
  if (!actions.includes(action)) return { ok: false, problem: `unknown action ${String(m.action)}` };
  const reason = cleanText(m.reason, MAX_REASON) ?? undefined;

  if (ctx.active && (action === "start" || action === "wait")) return { ok: false, problem: `${action} while a reward runs` };
  if (!ctx.active && (action === "raise" || action === "lower" || action === "hold" || action === "stop")) {
    return { ok: false, problem: `${action} with no reward running` };
  }
  if (action === "hold" || action === "stop" || action === "wait") {
    return { ok: true, move: { action, reason, ownerText: cleanText(m.ownerText, MAX_OWNER_TEXT) ?? undefined } };
  }

  if (!ctx.inHours) return { ok: false, problem: "outside your autopilot hours" };
  if (ctx.budgetDone) return { ok: false, problem: "the daily budget is used up" };
  const index = Number(m.offer);
  if (!Number.isInteger(index) || index < 0 || index >= ctx.menu.length) return { ok: false, problem: "reward not on the menu" };
  const offer = ctx.menu[index];
  const groups = Array.isArray(m.audience) ? [...new Set(m.audience.filter((g): g is PastGroup => PAST_CUSTOMERS.some((a) => a.group === g)))] : [];
  if (groups.length === 0) return { ok: false, problem: "no past-customer group" };
  if (Array.isArray(m.audience) && m.audience.length !== groups.length) return { ok: false, problem: "unknown group" };
  if (offer.offer_type === "bonus_points" && Number(offer.offer_value) > ctx.limits.maxPoints) return { ok: false, problem: "over the point limit" };
  if (hourCost(offer, groups) > ctx.leftCents) return { ok: false, problem: "over the daily budget" };
  if (ctx.active) {
    const cost = (o: BoostLevel) => o.cost_cents * o.visits_per_hour;
    const now = cost(ctx.active.offer);
    if (action === "raise" && cost(offer) <= now && groups.length <= ctx.active.audience.length) {
      return { ok: false, problem: "raise must offer more or reach more people" };
    }
    if (action === "lower" && cost(offer) >= now) return { ok: false, problem: "lower must offer less" };
  }
  const until = hourText(ctx.limits.close);
  const member = cleanText(m.memberText, MAX_MEMBER_TEXT);
  return {
    ok: true,
    move: {
      action,
      offer: index,
      audience: groups,
      reason,
      memberText: member && memberTextOk(member, offer, until, ctx.merchantName) ? member : undefined,
      ownerText: cleanText(m.ownerText, MAX_OWNER_TEXT) ?? undefined,
    },
  };
}

/** The rules: the same choices the autopilot made before the AI agent. Used when there is no valid AI move. */
export function rulesMove(ctx: HourContext, startLevel: number): AgentMove {
  const { check, active, menu, leftCents } = ctx;
  const last = check.pace.lastHour;
  const lastText = last ? `Last hour: ${last.visits} visits, usually ${last.usual}.` : "";
  if (active) {
    if (!check.slowNow) return { action: "stop", reason: `Visits are back near usual. ${lastText} No reward for people who come anyway.` };
    const next = menu[ctx.activeIndex + 1];
    if (check.lastGap <= -0.25 && next && leftCents >= hourCost(next, active.audience)) {
      return { action: "raise", offer: ctx.activeIndex + 1, audience: active.audience, reason: `${lastText} Still ${pct(check.lastGap)} below.` };
    }
    return { action: "hold", reason: `${lastText} ${check.lastGap >= 0 ? "Visits are back to usual." : "Visits are picking up."}` };
  }
  if (ctx.inHours && !ctx.budgetDone && check.slowNow && menu.length > 0) {
    const level = Math.min(startLevel, menu.length - 1);
    if (leftCents >= hourCost(menu[level], DEFAULT_AUDIENCE)) {
      const why = check.lastGap <= -0.25 ? `Visits are ${pct(check.lastGap)} below usual` : `${hourText(ctx.hour)} is one of your slowest hours`;
      return { action: "start", offer: level, audience: DEFAULT_AUDIENCE, reason: `${why}. ${lastText}` };
    }
  }
  return { action: "wait" };
}

/** Plays the day. With `peek`, stops at hour `now` before the move and returns what the agent sees. */
function play(input: AutopilotInput, peek: boolean): { day: AutopilotDay; ctx: HourContext | null } {
  const { merchantName, traffic, inventory, limits, now, startLevel = 0, undoHour = null, aiMoves = {} } = input;
  const day: AutopilotDay = { active: null, spentCents: 0, extraVisits: 0, boosts: {}, log: [], messages: [], nextStartLevel: startLevel };
  const first = Math.min(...traffic.map((t) => t.hour));
  const until = hourText(limits.close);
  const say = (hour: number, kind: LogKind, text: string, by: DecidedBy, note?: string) =>
    day.log.push({ hour, kind, text: text.charAt(0).toUpperCase() + text.slice(1), by, ...(note ? { note } : {}) });
  const tellOwner = (hour: number, text: string) =>
    day.messages.push({ id: `owner-${hour}-${day.messages.length}`, hour, audience: "owner", recipients: 1, groups: [], text });
  const tellMembers = (hour: number, audience: PastGroup[], text: string) =>
    day.messages.push({
      id: `members-${hour}-${day.messages.length}`,
      hour,
      audience: "members",
      recipients: recipientsFor(audience),
      groups: PAST_CUSTOMERS.filter((a) => audience.includes(a.group)).map((a) => a.label),
      text,
    });
  let activeIndex = -1;
  let budgetDone = false;

  const stop = (hour: number, reason: string, by: DecidedBy, lesson: { level: number; text: string } | null, ownerText?: string) => {
    const a = day.active;
    if (!a) return;
    say(hour, "stop", `${a.offer.label}. ${reason}`, by);
    tellOwner(
      hour,
      ownerText ??
        `Pointers agent: I stopped ${a.offer.label}. ${reason} Spent ${usd(day.spentCents)} of ${usd(limits.budgetCents)} today, about ${day.extraVisits} extra visits.`,
    );
    if (lesson) {
      day.nextStartLevel = lesson.level;
      say(hour, "lesson", lesson.text, "rules");
    }
    day.active = null;
    activeIndex = -1;
  };

  for (let hour = first + 1; hour <= now; hour++) {
    // 1. Count what the boost did in the hour that just ended.
    if (day.active) {
      const extra = visitsFor(day.active.offer, day.active.audience);
      day.boosts[hour - 1] = extra;
      day.extraVisits += extra;
      day.spentCents += extra * day.active.offer.cost_cents;
    }

    const check = checkHour(traffic, hour, day.boosts);
    const inHours = check.open && hour >= limits.open && hour < limits.close;
    const menu = ladder(limits, inventory, traffic, hour);
    const leftCents = limits.budgetCents - day.spentCents;
    if (day.active) activeIndex = menu.findIndex((l) => l.offer_value === day.active!.offer.offer_value);

    // 2. Hard limits. These run before any agent, AI or rules.
    if (undoHour !== null && hour >= undoHour) {
      if (day.active) stop(hour, "You replied UNDO.", "rules", null);
      continue;
    }
    if (day.active && !inHours) {
      const a = day.active;
      const level = Math.max(0, activeIndex);
      stop(
        hour,
        `Your autopilot hours end at ${until}.`,
        "rules",
        check.slowNow
          ? { level: Math.min(level + 1, menu.length - 1), text: `Visits stayed low with ${a.offer.label}. Next slow day it starts one step higher.` }
          : { level, text: `${a.offer.label} brought visits back. Next slow day it starts there.` },
      );
      continue;
    }
    if (day.active && leftCents < hourCost(day.active.offer, day.active.audience)) {
      stop(hour, `Another hour would go over your ${usd(limits.budgetCents)} daily budget. No more rewards today.`, "rules", null);
      budgetDone = true;
      continue;
    }

    const ctx: HourContext = {
      merchantName,
      hour,
      check,
      inHours,
      menu,
      audiences: PAST_CUSTOMERS,
      active: day.active,
      activeIndex,
      spentCents: day.spentCents,
      leftCents,
      budgetDone,
      extraVisits: day.extraVisits,
      limits,
      spoiling: stockLevels(inventory, traffic, hour)
        .filter((s) => s.item.use_by_days <= 1 && s.wasteRiskCents > 0)
        .sort((a, b) => b.wasteRiskCents - a.wasteRiskCents)
        .map((s) => ({ name: s.item.offer_name, wasteRiskCents: s.wasteRiskCents })),
      recent: day.log.slice(-4),
      ahead: traffic.filter((t) => t.hour >= hour && t.hour < hour + 4),
    };
    if (peek && hour === now) return { day, ctx };

    // 3. The move: the AI agent's if it passes the guardrail, else the rules'.
    const ai = aiMoves[hour];
    let move: AgentMove;
    let by: DecidedBy;
    let note: string | undefined;
    const checked = ai && !ai.error ? checkMove(ai, ctx) : null;
    if (ai && checked?.ok) {
      move = checked.move;
      by = ai.by;
      note = move.reason;
    } else {
      move = rulesMove(ctx, day.nextStartLevel);
      by = ai ? "rules-fallback" : "rules";
      note = ai?.error ? `AI agent gave no move: ${ai.error}.` : ai && checked && !checked.ok ? `AI move refused: ${checked.problem}.` : undefined;
    }
    const isAi = by === "ai" || by === "recorded-ai";
    const reasonText = isAi ? "" : (move.reason ?? "");

    // 4. Apply it.
    if (move.action === "wait") {
      if (isAi && note) say(hour, "wait", "No reward this hour.", by, note);
      continue;
    }
    if (move.action === "hold") {
      say(hour, "hold", `${day.active!.offer.label}. ${reasonText}`.trim(), by, note);
      if (isAi && move.ownerText) tellOwner(hour, move.ownerText);
      continue;
    }
    if (move.action === "stop") {
      const a = day.active!;
      stop(hour, isAi ? "The agent ended it." : reasonText, by, isAi ? null : { level: Math.max(0, activeIndex), text: `${a.offer.label} brought visits back. Next slow day it starts there.` }, isAi ? move.ownerText : undefined);
      if (note && isAi) day.log[day.log.length - 1].note = note;
      continue;
    }
    const offer = menu[move.offer!];
    const audience = move.audience!;
    const groups = PAST_CUSTOMERS.filter((a) => audience.includes(a.group)).map((a) => a.label).join(" and ");
    const memberText = move.memberText ?? `${merchantName}: ${move.action === "start" ? "" : "now "}${offer.label} for you until ${until}. A short walk away.`;
    if (move.action === "start") {
      say(hour, "start", `${offer.label} until ${until} for ${groups}. ${reasonText}`.trim(), by, note);
      tellOwner(hour, (isAi && move.ownerText) || `Pointers agent: ${(move.reason ?? "Slow hour").replace(/[.\s]+$/, "")}. I started ${offer.label} until ${until} for ${groups}, capped at ${usd(limits.budgetCents)} today. Reply UNDO to stop.`);
    } else {
      const from = day.active!.offer.label;
      say(hour, move.action, `${from} to ${offer.label} for ${groups}. ${reasonText}`.trim(), by, note);
      tellOwner(hour, (isAi && move.ownerText) || `Pointers agent: ${move.reason ?? ""} I ${move.action === "raise" ? "raised" : "lowered"} your reward to ${offer.label} until ${until}. Reply UNDO to stop.`.replace(/\s+/g, " "));
    }
    tellMembers(hour, audience, memberText);
    day.active = { offer, audience, startedHour: hour };
    activeIndex = move.offer!;
  }
  return { day, ctx: null };
}

export function runAutopilot(input: AutopilotInput): AutopilotDay {
  return play(input, false).day;
}

/**
 * What the agent sees at hour `now`, before it moves. Null when a hard limit decides the hour
 * (UNDO, hours over, budget gone) or the hour is outside the day: the agent is not asked then.
 */
export function hourContext(input: AutopilotInput): HourContext | null {
  return play(input, true).ctx;
}
