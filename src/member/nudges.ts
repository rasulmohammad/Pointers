// Nudge and visit rules that run on the phone. Pure functions, so live GPS and replay give the same result.
// The server makes the final nudge decision (daily limit, quiet hours, opt-in).

import { NUDGE_THRESHOLD_CENTS, type RankedPlace } from "../lib/ranking";
import { formatRate, formatWalk } from "../ui/format";
import type { GeoPoint } from "./location";

// ASSUMPTION: a visit is a stay within this distance of a place (DESIGN.md: 25 m).
export const VISIT_RADIUS_METRES = 25;

// ASSUMPTION: a visit is a stay of this long (DESIGN.md: about 2 minutes).
export const VISIT_DWELL_MS = 120_000;

// A text needs a stay within this distance of a partner, for this long.
// The 400 m pop-up shows on the phone only. Only this rule sends "near_partner" to the server.
export const TEXT_RADIUS_METRES = 60;
export const TEXT_DWELL_MS = 60_000;

/**
 * The best place to nudge for, or null.
 * Rules: a partner, ahead, open (or hours unknown), value at or above the threshold,
 * not sent before in this walk, and not marked "Don't ask here".
 */
export function pickNudge(
  ranked: readonly RankedPlace[],
  sentThisWalk: ReadonlySet<string>,
  dontAsk: ReadonlySet<string>,
): RankedPlace | null {
  for (const r of ranked) {
    if (!r.place.partner) continue;
    if (!r.ahead || r.open === false) continue;
    if (r.valueCents < NUDGE_THRESHOLD_CENTS) continue;
    if (sentThisWalk.has(r.place.id) || dontAsk.has(r.place.id)) continue;
    return r;
  }
  return null;
}

/** One short line with the reason, for the pop-up when the server sends no message. */
export function nudgeReason(r: RankedPlace): string {
  const parts: string[] = [];
  if (r.place.partner) parts.push(`${formatRate(r.place.partner.bilt_points_rate)} Bilt points`);
  const cardRate = r.bestCard?.earn_rates.dining;
  if (r.bestCard && cardRate) parts.push(`${formatRate(cardRate)} on your ${r.bestCard.name}`);
  const line = parts.join(" plus ");
  const perk = r.place.partner?.perk;
  if (perk) return line ? `${line}, and ${perk.charAt(0).toLowerCase()}${perk.slice(1)}.` : `${perk}.`;
  return line ? `${line}.` : "Rewards for you here.";
}

/** "2 min ahead" or "Right here". */
export function nudgeWhere(r: RankedPlace): string {
  const walk = formatWalk(r.distanceMetres);
  return walk === "Here" ? "Right here" : walk.replace(" walk", " ahead");
}

// ---------- Visits ----------

export interface VisitState {
  placeId: string | null;
  /** Timestamp of the first point near placeId. */
  since: number;
}

export const initialVisitState: VisitState = { placeId: null, since: 0 };

/**
 * Feeds one position. Returns the next state and the place id of a new stay, or null.
 * Walking past does not count: the member must stay within radiusMetres of the same partner for dwellMs.
 * The defaults are the visit rule. The text rule passes TEXT_RADIUS_METRES and TEXT_DWELL_MS.
 */
export function stepVisit(
  state: VisitState,
  point: GeoPoint,
  ranked: readonly RankedPlace[],
  reported: ReadonlySet<string>,
  radiusMetres = VISIT_RADIUS_METRES,
  dwellMs = VISIT_DWELL_MS,
): { state: VisitState; visited: string | null } {
  let nearest: RankedPlace | null = null;
  for (const r of ranked) {
    if (!r.place.partner || r.distanceMetres > radiusMetres) continue;
    if (!nearest || r.distanceMetres < nearest.distanceMetres) nearest = r;
  }

  if (!nearest) return { state: initialVisitState, visited: null };

  const id = nearest.place.id;
  const next = state.placeId === id ? state : { placeId: id, since: point.timestamp };
  const stayed = point.timestamp - next.since >= dwellMs;
  return { state: next, visited: stayed && !reported.has(id) ? id : null };
}

// ---------- "Don't ask here" (stored on the phone) ----------

const DONT_ASK_KEY = "pointers.member.dontAsk.v1";

export function loadDontAsk(storage: Pick<Storage, "getItem"> = localStorage): Set<string> {
  try {
    const ids = JSON.parse(storage.getItem(DONT_ASK_KEY) ?? "[]") as unknown;
    return new Set(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function saveDontAsk(ids: ReadonlySet<string>, storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(DONT_ASK_KEY, JSON.stringify([...ids]));
}
