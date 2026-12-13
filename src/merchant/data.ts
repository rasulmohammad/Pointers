// Fake merchant data for the console. Groups and totals only: no member appears here.
// Built on lib/fakes so IDs match. src/merchant/privacy.test.ts scans this file's exports.

import type { OfferRule, ResultRow, Suggestion } from "../../lib/contract";
import { fakePlaces, fakeRules, fakeSuggestionsResponse } from "../../lib/fakes";
import type { HourTraffic } from "./traffic";

export interface MerchantData {
  merchant: { id: string; name: string };
  traffic: HourTraffic[];
  suggestions: Suggestion[];
  rules: OfferRule[];
  results: ResultRow[];
  /** True: every number here is simulated. */
  simulated: boolean;
  /** Where the usual visits by hour come from. Absent: demo numbers. */
  /** Where the busy times come from. live: read from String when the page opened. */
  traffic_source?: { label: string; detail: string; live?: boolean };
}

const merchantPlace = fakePlaces.find((p) => p.id === fakeSuggestionsResponse.merchant_id) ?? fakePlaces[0];

// Open 11am to 11pm. The longest slow run is 2pm to 6pm.
const visitsByHour = [14, 38, 41, 22, 12, 9, 11, 30, 46, 44, 32, 18];

export const fakeMerchantData: MerchantData = {
  merchant: { id: merchantPlace.id, name: merchantPlace.name },
  traffic: visitsByHour.map((expected_visits, i) => ({ hour: 11 + i, expected_visits })),
  suggestions: fakeSuggestionsResponse.suggestions,
  rules: [
    ...fakeRules,
    {
      id: "r2",
      merchant_id: merchantPlace.id,
      target_group: "new_neighbor",
      offer_type: "bonus_points",
      offer_value: "300",
      offer_cost_cents: 0,
      hours: { open: "11:00", close: "22:00" },
      daily_limit: 10,
      status: "active",
      created_at: "2026-12-10T15:00:00Z",
    },
  ],
  results: [
    { rule_id: "r1", day: "2026-12-10", sent: 18, redeemed: 5, spend_cents: 21400, cost_cents: 1250 },
    { rule_id: "r2", day: "2026-12-10", sent: 7, redeemed: 2, spend_cents: 7800, cost_cents: 0 },
    { rule_id: "r1", day: "2026-12-11", sent: 20, redeemed: 7, spend_cents: 30100, cost_cents: 1750 },
    { rule_id: "r2", day: "2026-12-11", sent: 9, redeemed: 3, spend_cents: 11200, cost_cents: 0 },
    { rule_id: "r1", day: "2026-12-12", sent: 11, redeemed: 4, spend_cents: 16900, cost_cents: 1000 },
  ],
  simulated: true,
};
