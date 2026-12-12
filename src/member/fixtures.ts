// Temporary fakes for the member app. Delete when Bek's POST /api/event is on main.
// The shapes come from lib/contract.ts.

import type { EventRequest, EventResponse } from "../../lib/contract";
import { NUDGE_THRESHOLD_CENTS } from "../lib/ranking";

/**
 * Fake server decision for POST /api/event.
 * Guess: the real server also checks the daily limit, quiet hours and opt-in. The fake only checks the value.
 */
export function fakeEventResponse(body: EventRequest): EventResponse {
  if (body.kind === "visited") {
    return { nudged: false, reason: "visit_recorded", offer: null, message: null };
  }
  if (body.value_cents < NUDGE_THRESHOLD_CENTS) {
    return { nudged: false, reason: "below_threshold", offer: null, message: null };
  }
  // message null: the app writes the line from the place rewards.
  return { nudged: true, reason: "fake_nudge", offer: null, message: null };
}
