// Picks which Bilt MCP tools a sync calls, and puts each tool in an Account page section.
import { MAX_SYNC_CALLS, SECTION_ORDER, WRITE_TOOLS } from "./types";
import type { McpTool, SectionId } from "./types";

// The checks run in this order. The first match wins.
// Offers come first so "rent_day_offers" is an offer, not housing.
// Dining, fitness and travel come before card so "booking" and "reservation" stay in their area.
// Housing comes before card so "rent_payment_history" is housing.
// Card comes before points so "card_payment_status" is card.
const RULES: [SectionId, string[]][] = [
  ["offers", ["offer", "perk", "benefit"]],
  ["dining", ["dining", "restaurant", "reservation", "resy"]],
  ["fitness", ["fitness", "class", "studio"]],
  ["travel", ["trip", "travel", "flight", "hotel", "booking", "receipt", "lounge", "airline"]],
  ["housing", ["rent", "lease", "unit", "housing", "invoice", "mortgage", "loan", "autopay"]],
  ["card", ["card", "transaction", "statement", "spend", "payment", "bonus"]],
  ["points", ["points", "tier", "status", "bilt_cash", "earning", "transfer", "loyalty", "referral"]],
];

// Lower case, with "_" between words and at both ends, so "_rent" does not match "current".
function words(text: string): string {
  return `_${text.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_`;
}

function match(text: string): SectionId | null {
  const w = words(text);
  for (const [section, keys] of RULES) {
    if (keys.some((k) => w.includes(`_${k}`))) return section;
  }
  return null;
}

// Real Bilt MCP tools that give the best overview, read from tools/list on Dec 12, 2026.
// Listed in rounds: the first tool of each section, then the second, and so on.
// A sync calls these first (when they exist), then fills the rest by keyword.
const PRIORITY: [string, SectionId][] = [
  ["get_loyalty_user", "points"],
  ["get_bilt_card_transactions", "card"],
  ["get_payment_history_v3", "housing"],
  ["get_latest_reservations", "dining"],
  ["get_fitness_classes_bookings", "fitness"],
  ["get_travel_bookings", "travel"],
  ["get_offers", "offers"],
  ["get_loyalty_activity", "points"],
  ["get_bilt_card_account_summary", "card"],
  ["get_active_invoices", "housing"],
  ["get_past_fitness_bookings", "fitness"],
  ["get_user_trips", "travel"],
  ["get_cardholder_offers_info", "offers"],
  ["get_bilt_cash_info", "points"],
  ["get_bilt_card_statement", "card"],
  ["list_my_leases", "housing"],
  ["get_airline_credits", "travel"],
  ["get_rent_day_offers_info", "offers"],
  ["get_rent_credit_balance", "housing"],
  ["get_autopays", "housing"],
];
const PRIORITY_SECTION = new Map(PRIORITY);
const PRIORITY_RANK = new Map(PRIORITY.map(([name], i) => [name, i]));

/** The Account page section for a tool. Known tools first, then the name, then the description. */
export function sectionFor(name: string, description?: string): SectionId {
  return PRIORITY_SECTION.get(name) ?? match(name) ?? (description ? match(description) : null) ?? "other";
}

// These tools need inputs, and a sync calls every tool with {}.
const NEEDS_INPUT = ["search", "availability", "lookup"];

// Names with these words give a good overview, so they go first in a section.
const PREFERRED = ["list", "history", "transactions", "statements", "balance", "summary", "upcoming"];

function preference(name: string): number {
  const n = name.toLowerCase();
  if (PREFERRED.some((p) => n.includes(p))) return 0;
  if (n.includes("get")) return 1;
  return 2;
}

/** The read-only tools a sync calls with {}: known tools first, then section order. At most `max`. */
export function selectTools(tools: McpTool[], max = MAX_SYNC_CALLS): { tool: McpTool; section: SectionId }[] {
  const write = new Set<string>(WRITE_TOOLS);
  return tools
    .filter((t) => !write.has(t.name))
    .filter((t) => !(t.inputSchema?.required && t.inputSchema.required.length > 0))
    .filter((t) => !NEEDS_INPUT.some((k) => t.name.toLowerCase().includes(k)))
    .map((tool) => ({ tool, section: sectionFor(tool.name, tool.description) }))
    .sort(
      (a, b) =>
        (PRIORITY_RANK.get(a.tool.name) ?? Infinity) - (PRIORITY_RANK.get(b.tool.name) ?? Infinity) ||
        SECTION_ORDER.indexOf(a.section) - SECTION_ORDER.indexOf(b.section) ||
        preference(a.tool.name) - preference(b.tool.name),
    )
    .slice(0, Math.max(0, max));
}
