// Shared contract for the member app, the merchant console and the backend.
// Owner: Rasul. Every change needs a PR and an announcement to the team.
//
// Conventions:
// - IDs are strings.
// - Money is in US cents, as integers.
// - Times are ISO 8601 strings. Clock times ("09:30") are local New York time.
// - Merchant-facing responses hold groups and totals only. They never hold a member ID.

// ---------- Core records (docs/DESIGN.md, "Core records") ----------

export type Day = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

/** Open and close clock times, for example { open: "09:00", close: "22:00" }. */
export interface OpenHours {
  open: string;
  close: string;
}

export interface Place {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  cuisine: string | null;
  /** Null when unknown. NYC Open Data has no opening hours. */
  hours: Partial<Record<Day, OpenHours[]>> | null;
  /** NYC letter grade (A, B, C, N, Z, P) or null if never graded. */
  health_grade: string | null;
  source: string;
}

export interface Partner {
  place_id: string;
  /** Bilt points per dollar, 1 to 10. Real partners show 4x. */
  bilt_points_rate: number;
  perk: string | null;
  /** Estimated dollar value of the perk, in cents. */
  perk_value_cents: number;
  accepts_bilt_cash: boolean;
  /** False means the app shows "estimated". */
  confirmed: boolean;
  source_url: string | null;
}

export type SpendCategory = "dining" | "grocery" | "other";

export interface Card {
  id: string;
  name: string;
  /** Points per dollar. Null when no source states the rate. */
  earn_rates: Record<SpendCategory, number | null>;
  source_url: string | null;
}

export interface Member {
  id: string;
  home_lat: number;
  home_lng: number;
  linked_card_ids: string[];
  opted_in_texts: boolean;
  /** Demo only. Null for simulated members. */
  phone: string | null;
  simulated: boolean;
}

export interface Visit {
  id: string;
  member_id: string;
  place_id: string;
  timestamp: string;
  amount_cents: number;
  simulated: boolean;
}

export type TargetGroup =
  | "lapsed_regular"
  | "new_neighbor"
  | "nearby_slow_hour"
  | "near_milestone";

export type OfferType = "free_item" | "bonus_points" | "discount";

export type RuleStatus = "active" | "paused";

export interface OfferRule {
  id: string;
  /** The place ID of the merchant. */
  merchant_id: string;
  target_group: TargetGroup;
  offer_type: OfferType;
  /** free_item: item name. bonus_points: points as text. discount: percent as text. */
  offer_value: string;
  /** Estimated cost to the merchant for one redemption, in cents. */
  offer_cost_cents: number;
  hours: OpenHours;
  daily_limit: number;
  status: RuleStatus;
  created_at: string;
}

export type Channel = "in_app" | "photon_text";

export interface Offer {
  id: string;
  rule_id: string;
  member_id: string;
  sent_at: string;
  channel: Channel;
  redeemed_at: string | null;
  spend_cents: number | null;
  simulated: boolean;
}

export interface Special {
  id: string;
  /** A card ID or a partner place ID. */
  card_or_partner_id: string;
  description: string;
  starts: string | null;
  ends: string | null;
  source_url: string | null;
}

// ---------- Endpoints ----------

/** GET /places?area=chelsea-west-village */
export interface PlacesRequest {
  area: string;
}
export interface PlaceWithRewards extends Place {
  partner: Partner | null;
  specials: Special[];
}
export interface PlacesResponse {
  area: string;
  places: PlaceWithRewards[];
  cards: Card[];
  generated_at: string;
}

/** POST /event */
export type EventKind = "near_partner" | "visited";
export interface EventRequest {
  member_id: string;
  place_id: string;
  kind: EventKind;
  /** Estimated value the phone computed for this place, in cents. */
  value_cents: number;
}
export interface EventResponse {
  nudged: boolean;
  /** Why the server did or did not nudge, for example "daily_limit_reached". */
  reason: string;
  offer: Offer | null;
  message: string | null;
}

/**
 * POST /member. Onboarding saves the text opt-in of a web member.
 * member_id must start with "web_". phone is US E.164 (+1 and 10 digits).
 * opted_in_texts true needs a phone. When it is false, the server stores phone as null.
 */
export interface MemberOptInRequest {
  member_id: string;
  phone: string | null;
  opted_in_texts: boolean;
}
export interface MemberOptInResponse {
  member_id: string;
  opted_in_texts: boolean;
}

/** GET /suggestions?merchant=<place id> */
export interface SuggestionsRequest {
  merchant: string;
}
export interface Suggestion {
  target_group: TargetGroup;
  group_size: number;
  /** One line built from the rule that fired. Describes a group, never one member. */
  reason: string;
  offer_type: OfferType;
  offer_value: string;
  expected_cost_cents: number;
  expected_return_cents: number;
  /** True: the numbers come from assumptions in one config file. */
  is_estimate: boolean;
}
export interface SuggestionsResponse {
  merchant_id: string;
  suggestions: Suggestion[];
}

/** POST /rules */
export type RulesRequest = Omit<OfferRule, "id" | "status" | "created_at">;
export interface RulesResponse {
  rule: OfferRule;
}

/** GET /results?merchant=<place id> */
export interface ResultsRequest {
  merchant: string;
}
export interface ResultRow {
  rule_id: string;
  /** YYYY-MM-DD, New York time. */
  day: string;
  sent: number;
  redeemed: number;
  spend_cents: number;
  cost_cents: number;
}
export interface ResultsResponse {
  merchant_id: string;
  rows: ResultRow[];
}

/** Error body for every endpoint. */
export interface ErrorResponse {
  error: string;
}

// ---------- Field lists (the schema test compares these with db/schema.sql) ----------

export const TABLE_FIELDS = {
  place: ["id", "name", "address", "lat", "lng", "cuisine", "hours", "health_grade", "source"],
  partner: [
    "place_id",
    "bilt_points_rate",
    "perk",
    "perk_value_cents",
    "accepts_bilt_cash",
    "confirmed",
    "source_url",
  ],
  card: ["id", "name", "earn_rates", "source_url"],
  member: ["id", "home_lat", "home_lng", "linked_card_ids", "opted_in_texts", "phone", "simulated"],
  visit: ["id", "member_id", "place_id", "timestamp", "amount_cents", "simulated"],
  offer_rule: [
    "id",
    "merchant_id",
    "target_group",
    "offer_type",
    "offer_value",
    "offer_cost_cents",
    "hours",
    "daily_limit",
    "status",
    "created_at",
  ],
  offer: [
    "id",
    "rule_id",
    "member_id",
    "sent_at",
    "channel",
    "redeemed_at",
    "spend_cents",
    "simulated",
  ],
  special: ["id", "card_or_partner_id", "description", "starts", "ends", "source_url"],
} as const satisfies {
  place: readonly (keyof Place)[];
  partner: readonly (keyof Partner)[];
  card: readonly (keyof Card)[];
  member: readonly (keyof Member)[];
  visit: readonly (keyof Visit)[];
  offer_rule: readonly (keyof OfferRule)[];
  offer: readonly (keyof Offer)[];
  special: readonly (keyof Special)[];
};
