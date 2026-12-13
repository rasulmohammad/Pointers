// Mock live data for the merchant Live tab: today's sales, the stock room and a ticket feed.
// All of it is simulated. Groups, tickets and totals only: no member appears here.
// src/merchant/privacy.test.ts scans this file's exports.

import { slowHours, type HourTraffic } from "./traffic";

/** One stock item in the kitchen. */
export interface InventoryItem {
  id: string;
  name: string;
  /** The free-item offer text, for example "Free burrata". */
  offer_name: string;
  unit: string;
  /** Units at opening (11am). */
  start_on_hand: number;
  /** Units one visit uses on average. */
  per_visit: number;
  /** What one unit costs the restaurant, in cents. */
  unit_cost_cents: number;
  /** Days until the item spoils. 1 = it must sell today. */
  use_by_days: number;
}

export const AVERAGE_CHECK_CENTS = 4200;
export const SEATS = 40;

// Usual visits by hour is the Today forecast (data.ts or real Google busy times). Today is simulated:
// close to usual in busy hours, and lower than usual in the restaurant's own slow hours.
// Values multiply the usual number of visits.
const BUSY_FACTOR = [1.05, 0.96, 0.9, 0.94, 1.0, 1.02, 0.85];
const SLOW_FACTOR = [0.62, 0.48, 0.5, 0.55, 0.6, 0.58];

/** The simulated share of usual visits for each hour today. */
function todayFactors(traffic: HourTraffic[]): number[] {
  const slow = slowHours(traffic);
  let run = 0;
  return traffic.map((t, i) => {
    if (!slow.has(t.hour)) {
      run = 0;
      return BUSY_FACTOR[i % BUSY_FACTOR.length];
    }
    return SLOW_FACTOR[run++ % SLOW_FACTOR.length];
  });
}

export const fakeInventory: InventoryItem[] = [
  { id: "burrata", name: "Burrata", offer_name: "Free burrata starter", unit: "balls", start_on_hand: 34, per_visit: 0.06, unit_cost_cents: 380, use_by_days: 1 },
  { id: "tiramisu", name: "Tiramisu", offer_name: "Free tiramisu", unit: "portions", start_on_hand: 40, per_visit: 0.08, unit_cost_cents: 210, use_by_days: 2 },
  { id: "branzino", name: "Branzino", offer_name: "Free branzino upgrade", unit: "fish", start_on_hand: 20, per_visit: 0.07, unit_cost_cents: 940, use_by_days: 2 },
  { id: "spritz", name: "Aperol spritz", offer_name: "Free spritz", unit: "pours", start_on_hand: 120, per_visit: 0.18, unit_cost_cents: 160, use_by_days: 30 },
  { id: "focaccia", name: "Focaccia", offer_name: "Free focaccia", unit: "loaves", start_on_hand: 22, per_visit: 0.05, unit_cost_cents: 120, use_by_days: 1 },
  { id: "short-rib", name: "Short rib", offer_name: "Free short rib upgrade", unit: "portions", start_on_hand: 24, per_visit: 0.06, unit_cost_cents: 720, use_by_days: 3 },
];

/** Extra visits that a running boost brought in, by hour. */
export type Boosts = Partial<Record<number, number>>;

/** Visits today at each hour, with the extra visits from boosts. Hours after `now` are the usual forecast. */
export function todayVisits(traffic: HourTraffic[], now: number, boosts: Boosts = {}): HourTraffic[] {
  const factor = todayFactors(traffic);
  return traffic.map((t, i) => ({
    hour: t.hour,
    expected_visits:
      t.hour < now ? Math.round(t.expected_visits * factor[i]) + (boosts[t.hour] ?? 0) : t.expected_visits,
  }));
}

export interface SalesSnapshot {
  /** Hour of the day the snapshot is for. */
  now: number;
  visitsSoFar: number;
  usualVisitsSoFar: number;
  salesCents: number;
  usualSalesCents: number;
  /** Visits in the last full hour, and the usual number for that hour. */
  lastHour: { visits: number; usual: number } | null;
  /** Share of seats in use in the last full hour, 0 to 1. */
  tablesInUse: number;
}

export function salesSnapshot(traffic: HourTraffic[], now: number, boosts: Boosts = {}): SalesSnapshot {
  const today = todayVisits(traffic, now, boosts);
  const done = (list: HourTraffic[]) => list.filter((t) => t.hour < now);
  const sum = (list: HourTraffic[]) => list.reduce((a, t) => a + t.expected_visits, 0);
  const visitsSoFar = sum(done(today));
  const usualVisitsSoFar = sum(done(traffic));
  const last = today.find((t) => t.hour === now - 1);
  const lastUsual = traffic.find((t) => t.hour === now - 1);
  return {
    now,
    visitsSoFar,
    usualVisitsSoFar,
    salesCents: visitsSoFar * AVERAGE_CHECK_CENTS,
    usualSalesCents: usualVisitsSoFar * AVERAGE_CHECK_CENTS,
    lastHour: last && lastUsual ? { visits: last.expected_visits, usual: lastUsual.expected_visits } : null,
    // One visit is about 2 covers, and a table turns about once an hour.
    tablesInUse: last ? Math.min(1, (last.expected_visits * 2) / SEATS / 2) : 0,
  };
}

export interface StockLevel {
  item: InventoryItem;
  onHand: number;
  /** Units the rest of today will use at the usual pace. */
  needRestOfDay: number;
  /** Units left over at close. Negative: the item runs out. */
  surplus: number;
  /** Cost of what will spoil at close, in cents. Only items that spoil within a day. */
  wasteRiskCents: number;
  status: "high" | "ok" | "low";
}

export function stockLevels(
  inventory: InventoryItem[],
  traffic: HourTraffic[],
  now: number,
  boosts: Boosts = {},
): StockLevel[] {
  const today = todayVisits(traffic, now, boosts);
  const used = today.filter((t) => t.hour < now).reduce((a, t) => a + t.expected_visits, 0);
  const rest = traffic.filter((t) => t.hour >= now).reduce((a, t) => a + t.expected_visits, 0);
  return inventory.map((item) => {
    const onHand = Math.max(0, Math.round(item.start_on_hand - item.per_visit * used));
    const need = Math.round(item.per_visit * rest);
    const surplus = onHand - need;
    const spoils = item.use_by_days <= 1;
    return {
      item,
      onHand,
      needRestOfDay: need,
      surplus,
      wasteRiskCents: spoils && surplus > 0 ? surplus * item.unit_cost_cents : 0,
      status: surplus > Math.max(3, need * 0.5) ? "high" : surplus < 0 ? "low" : "ok",
    };
  });
}

/** One closed check in the sales feed. No member data: only party size, total and tags. */
export interface Ticket {
  id: string;
  /** Minutes after midnight, New York time. */
  minute: number;
  covers: number;
  total_cents: number;
  bilt: boolean;
  /** True: the check used a Pointers offer. */
  offer: boolean;
}

/** Small seeded random numbers, so the feed is the same on each load. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export function makeTicket(rand: () => number, minute: number, id: string, offerShare = 0): Ticket {
  const covers = 1 + Math.floor(rand() * 4);
  const perCover = 1800 + Math.floor(rand() * 2200);
  return {
    id,
    minute,
    covers,
    total_cents: Math.round((covers * perCover) / 100) * 100,
    bilt: rand() < 0.42,
    offer: rand() < offerShare,
  };
}

/** The checks closed before `now`, newest first. About one check for every two visits. */
export function ticketsBefore(traffic: HourTraffic[], now: number, limit = 8, boosts: Boosts = {}): Ticket[] {
  const rand = seeded(1212);
  const out: Ticket[] = [];
  for (const t of todayVisits(traffic, now, boosts)) {
    if (t.hour >= now) break;
    const n = Math.max(1, Math.round(t.expected_visits / 2));
    // In a boosted hour, about one check in three used the offer.
    const offerShare = boosts[t.hour] ? 0.35 : 0;
    for (let i = 0; i < n; i++) {
      const minute = t.hour * 60 + Math.floor(((i + rand()) / n) * 60);
      out.push(makeTicket(rand, minute, `t-${t.hour}-${i}`, offerShare));
    }
  }
  return out.reverse().slice(0, limit);
}
