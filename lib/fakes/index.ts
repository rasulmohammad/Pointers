// Fake data for every part of the app. Used when FAKE_<PART>=true.
// Names, rates and perks here are invented. Do not show them as real Bilt data.

import type {
  Card,
  Member,
  Offer,
  OfferRule,
  Partner,
  Place,
  PlacesResponse,
  ResultsResponse,
  Special,
  SuggestionsResponse,
  Visit,
} from "../contract";

const SOURCE = "fake";

function place(id: string, name: string, address: string, lat: number, lng: number, cuisine: string): Place {
  return {
    id,
    name,
    address,
    lat,
    lng,
    cuisine,
    hours: {
      mon: [{ open: "08:00", close: "22:00" }],
      tue: [{ open: "08:00", close: "22:00" }],
      wed: [{ open: "08:00", close: "22:00" }],
      thu: [{ open: "08:00", close: "22:00" }],
      fri: [{ open: "08:00", close: "23:00" }],
      sat: [{ open: "09:00", close: "23:00" }],
      sun: [{ open: "09:00", close: "21:00" }],
    },
    health_grade: "A",
    source: SOURCE,
  };
}

// Around Chelsea Market and the West Village.
export const fakePlaces: Place[] = [
  place("p1", "Ruby's Kitchen (fake)", "75 9th Ave, New York, NY 10011", 40.7424, -74.0061, "American"),
  place("p2", "Joe's Noodles (fake)", "88 10th Ave, New York, NY 10011", 40.7431, -74.0078, "Chinese"),
  place("p3", "Hudson Bagels (fake)", "502 Hudson St, New York, NY 10014", 40.7336, -74.0062, "Bagels/Pretzels"),
  place("p4", "Bleecker Pizza (fake)", "260 Bleecker St, New York, NY 10014", 40.7316, -74.0034, "Pizza"),
  place("p5", "Perry Coffee (fake)", "45 Perry St, New York, NY 10014", 40.7357, -74.0029, "Coffee/Tea"),
  place("p6", "Gansevoort Tacos (fake)", "55 Gansevoort St, New York, NY 10014", 40.7394, -74.0068, "Mexican"),
  place("p7", "8th Ave Thai (fake)", "210 8th Ave, New York, NY 10011", 40.7442, -73.9999, "Thai"),
  place("p8", "Jane St Diner (fake)", "30 Jane St, New York, NY 10014", 40.7380, -74.0030, "American"),
  place("p9", "Christopher Sushi (fake)", "110 Christopher St, New York, NY 10014", 40.7332, -74.0050, "Japanese"),
  place("p10", "High Line Salads (fake)", "450 W 15th St, New York, NY 10011", 40.7418, -74.0059, "Salads"),
];

export const fakePartners: Partner[] = [
  {
    place_id: "p1",
    bilt_points_rate: 3,
    perk: "Free dessert",
    perk_value_cents: 600,
    accepts_bilt_cash: true,
    confirmed: false,
    source_url: null,
  },
  {
    place_id: "p5",
    bilt_points_rate: 2,
    perk: "Free pastry with any drink",
    perk_value_cents: 400,
    accepts_bilt_cash: false,
    confirmed: false,
    source_url: null,
  },
  {
    place_id: "p8",
    bilt_points_rate: 1,
    perk: null,
    perk_value_cents: 0,
    accepts_bilt_cash: true,
    confirmed: false,
    source_url: null,
  },
];

export const fakeCards: Card[] = [
  { id: "c1", name: "Demo Dining Card", earn_rates: { dining: 4, grocery: 1, other: 1 }, source_url: null },
  { id: "c2", name: "Demo Grocery Card", earn_rates: { dining: 1, grocery: 3, other: 1 }, source_url: null },
  { id: "c3", name: "Demo Flat Card", earn_rates: { dining: 2, grocery: 2, other: 2 }, source_url: null },
];

export const fakeMembers: Member[] = [
  { id: "m1", home_lat: 40.7401, home_lng: -74.0045, linked_card_ids: ["c1"], opted_in_texts: true, phone: null, simulated: true },
  { id: "m2", home_lat: 40.7350, home_lng: -74.0040, linked_card_ids: ["c2", "c3"], opted_in_texts: false, phone: null, simulated: true },
  { id: "m3", home_lat: 40.7445, home_lng: -74.0010, linked_card_ids: ["c3"], opted_in_texts: true, phone: null, simulated: true },
  { id: "m4", home_lat: 40.7322, home_lng: -74.0055, linked_card_ids: ["c1", "c2"], opted_in_texts: false, phone: null, simulated: true },
  { id: "m5", home_lat: 40.7390, home_lng: -74.0070, linked_card_ids: [], opted_in_texts: false, phone: null, simulated: true },
];

export const fakeVisits: Visit[] = [
  { id: "v1", member_id: "m1", place_id: "p1", timestamp: "2026-10-02T19:10:00Z", amount_cents: 4200, simulated: true },
  { id: "v2", member_id: "m1", place_id: "p1", timestamp: "2026-10-16T19:30:00Z", amount_cents: 3800, simulated: true },
  { id: "v3", member_id: "m2", place_id: "p5", timestamp: "2026-12-01T13:05:00Z", amount_cents: 650, simulated: true },
  { id: "v4", member_id: "m3", place_id: "p8", timestamp: "2026-12-08T12:40:00Z", amount_cents: 2100, simulated: true },
  { id: "v5", member_id: "m4", place_id: "p1", timestamp: "2026-11-20T20:00:00Z", amount_cents: 5100, simulated: true },
];

export const fakeRules: OfferRule[] = [
  {
    id: "r1",
    merchant_id: "p1",
    target_group: "lapsed_regular",
    offer_type: "free_item",
    offer_value: "Free dessert",
    offer_cost_cents: 250,
    hours: { open: "14:00", close: "17:00" },
    daily_limit: 20,
    status: "active",
    created_at: "2026-12-12T15:00:00Z",
  },
];

export const fakeOffers: Offer[] = [
  { id: "o1", rule_id: "r1", member_id: "m1", sent_at: "2026-12-12T19:20:00Z", channel: "photon_text", redeemed_at: "2026-12-12T19:45:00Z", spend_cents: 3900, simulated: true },
  { id: "o2", rule_id: "r1", member_id: "m4", sent_at: "2026-12-12T19:50:00Z", channel: "in_app", redeemed_at: null, spend_cents: null, simulated: true },
];

export const fakeSpecials: Special[] = [
  { id: "s1", card_or_partner_id: "p5", description: "Double points before 10am (fake)", starts: null, ends: null, source_url: null },
];

// ---------- Fake endpoint responses ----------

export const fakePlacesResponse: PlacesResponse = {
  area: "chelsea-west-village",
  places: fakePlaces.map((p) => ({
    ...p,
    partner: fakePartners.find((x) => x.place_id === p.id) ?? null,
    specials: fakeSpecials.filter((s) => s.card_or_partner_id === p.id),
  })),
  cards: fakeCards,
  generated_at: "2026-12-12T16:00:00Z",
};

export const fakeSuggestionsResponse: SuggestionsResponse = {
  merchant_id: "p1",
  suggestions: [
    {
      target_group: "lapsed_regular",
      group_size: 14,
      reason: "14 lapsed regulars: each visited 5+ times, none in the last 4 weeks, all within a 10-minute walk.",
      offer_type: "free_item",
      offer_value: "Free dessert",
      expected_cost_cents: 1050,
      expected_return_cents: 8400,
      is_estimate: true,
    },
    {
      target_group: "nearby_slow_hour",
      group_size: 31,
      reason: "31 members often walk past between 2pm and 5pm, your slowest hours.",
      offer_type: "bonus_points",
      offer_value: "500",
      expected_cost_cents: 900,
      expected_return_cents: 5200,
      is_estimate: true,
    },
  ],
};

export const fakeResultsResponse: ResultsResponse = {
  merchant_id: "p1",
  rows: [
    // At least 5 sent: merchants never see a group under 5 members.
    { rule_id: "r1", day: "2026-12-12", sent: 6, redeemed: 2, spend_cents: 7800, cost_cents: 500 },
  ],
};
