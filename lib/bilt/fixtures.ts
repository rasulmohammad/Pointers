// Fake Bilt account data for demos and tests. Every name and merchant here is made up.
import type { SectionId, ToolSnapshot } from "./types";

function daysFrom(now: Date, days: number): string {
  return new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

/** One snapshot for each fake tool. Covers every section except "other". */
export function fixtureSnapshots(now = new Date()): ToolSnapshot[] {
  const fetched_at = now.toISOString();
  const d = (days: number) => daysFrom(now, days);
  const snap = (tool: string, section: SectionId, data: unknown): ToolSnapshot => ({
    tool,
    section,
    ok: true,
    data,
    error: null,
    fetched_at,
  });

  const earning = [
    { date: d(-2), description: "Demo Coffee Bar, West Village", points: 54, kind: "dining" },
    { date: d(-4), description: "Rent payment", points: 2500, kind: "rent" },
    { date: d(-6), description: "Demo Pilates Studio, Chelsea", points: 76, kind: "fitness" },
    { date: d(-9), description: "Demo Market, Chelsea", points: 41, kind: "card" },
    { date: d(-12), description: "Rent Day bonus", points: 500, kind: "bonus" },
    { date: d(-15), description: "Demo Trattoria, West Village", points: 186, kind: "dining" },
    { date: d(-20), description: "Demo Airline ticket", points: 642, kind: "travel" },
    { date: d(-26), description: "Referral bonus: Jamie Demo", points: 2500, kind: "referral" },
  ];

  const transactions = [
    { merchant: "Demo Coffee Bar, West Village", amount_cents: 1825, date: d(-2), category: "Dining", points: 54 },
    { merchant: "Demo Market, Chelsea", amount_cents: 4130, date: d(-3), category: "Groceries", points: 41 },
    { merchant: "Demo Pilates Studio, Chelsea", amount_cents: 3800, date: d(-6), category: "Fitness", points: 76 },
    { merchant: "Demo Pharmacy, West Village", amount_cents: 1299, date: d(-7), category: "Health", points: 13 },
    { merchant: "Demo Bookshop, West Village", amount_cents: 2650, date: d(-8), category: "Shopping", points: 27 },
    { merchant: "Demo Taxi Co", amount_cents: 2340, date: d(-10), category: "Transit", points: 23 },
    { merchant: "Demo Trattoria, West Village", amount_cents: 6200, date: d(-15), category: "Dining", points: 186 },
    { merchant: "Demo Wine Shop, Chelsea", amount_cents: 3475, date: d(-16), category: "Shopping", points: 35 },
    { merchant: "Demo Bakery, Chelsea", amount_cents: 975, date: d(-18), category: "Dining", points: 29 },
    { merchant: "Demo Airline", amount_cents: 32100, date: d(-20), category: "Travel", points: 642 },
    { merchant: "Demo Hardware, Chelsea", amount_cents: 1850, date: d(-22), category: "Home", points: 19 },
    { merchant: "Demo Noodle House, West Village", amount_cents: 4410, date: d(-25), category: "Dining", points: 132 },
  ];

  const rentHistory = [-4, -34, -65, -95, -126, -156].map((days) => ({
    date: d(days),
    amount_cents: 345000,
    status: "paid",
    points: 2500,
  }));

  return [
    snap("get_points_balance", "points", {
      points: 48_215,
      bilt_cash_cents: 1250,
      tier: "Silver",
      next_tier: "Gold",
      progress: { points_this_year: 38_400, points_needed: 50_000, percent: 77 },
    }),
    snap("get_points_earning_history", "points", earning),
    snap("get_card_balance", "card", {
      card_name: "Bilt Mastercard (Demo)",
      last_four: "0000",
      balance_cents: 84_225,
      statement_balance_cents: 61_890,
      minimum_due_cents: 3500,
      due_date: d(12),
    }),
    snap("get_card_transactions", "card", transactions),
    snap("get_card_statements", "card", [
      { period_end: d(-18), balance_cents: 61_890, points_earned: 1342 },
      { period_end: d(-49), balance_cents: 72_410, points_earned: 1580 },
      { period_end: d(-79), balance_cents: 55_020, points_earned: 1104 },
    ]),
    snap("get_rent_balance", "housing", {
      property: "Demo Lofts, 100 Example St, Chelsea",
      unit: "4B",
      balance_cents: 345000,
      due_date: d(19),
      autopay: true,
    }),
    snap("get_rent_payment_history", "housing", rentHistory),
    snap("get_dining_reservations", "dining", {
      upcoming: [
        { restaurant: "Demo Trattoria, West Village", date: d(3), time: "19:30", party_size: 2 },
        { restaurant: "Demo Oyster Bar, Chelsea", date: d(9), time: "20:00", party_size: 4 },
      ],
      past: [
        { restaurant: "Demo Noodle House, West Village", date: d(-25), time: "18:45", party_size: 2 },
        { restaurant: "Demo Bistro, Chelsea", date: d(-40), time: "19:00", party_size: 3 },
        { restaurant: "Demo Taqueria, West Village", date: d(-58), time: "12:30", party_size: 2 },
      ],
    }),
    snap("get_fitness_bookings", "fitness", [
      { studio: "Demo Pilates Studio, Chelsea", class_name: "Reformer 50", date: d(1), time: "07:00" },
      { studio: "Demo Cycle, West Village", class_name: "Rhythm Ride", date: d(4), time: "18:15" },
    ]),
    snap("get_trips", "travel", [
      { destination: "Demo City", start_date: d(21), end_date: d(25), type: "flight", status: "booked" },
      { destination: "Example Beach", start_date: d(-60), end_date: d(-55), type: "hotel", status: "completed" },
    ]),
    snap("get_offers", "offers", [
      { title: "3x points at Demo Coffee Bar", merchant: "Demo Coffee Bar, West Village", ends: d(10) },
      { title: "Free class at Demo Cycle", merchant: "Demo Cycle, West Village", ends: d(14) },
      { title: "Rent Day: double points on dining", merchant: null, ends: d(19) },
      { title: "$10 Bilt Cash at Demo Market", merchant: "Demo Market, Chelsea", ends: d(30) },
      { title: "500 bonus points on Demo Airline", merchant: "Demo Airline", ends: d(45) },
    ]),
  ];
}
