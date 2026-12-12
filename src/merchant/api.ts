// Calls from the merchant console to Netlify Functions.

import type { ErrorResponse, OfferRule, RulesRequest, RulesResponse } from "../../lib/contract";

export type SaveRule = (rule: RulesRequest) => Promise<OfferRule>;

/** POST /api/rules. Throws an Error with a message the merchant can read. */
export const postRule: SaveRule = async (rule) => {
  let res: Response;
  try {
    res = await fetch("/api/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rule),
    });
  } catch {
    throw new Error("Could not reach the server. Check the connection and try again.");
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ErrorResponse | null;
    throw new Error(body?.error ? `Not saved: ${body.error}.` : `Not saved (error ${res.status}). Try again.`);
  }
  return ((await res.json()) as RulesResponse).rule;
};

/** For the demo page with ?fake: saves in memory only. */
export const fakeSaveRule: SaveRule = async (rule) => ({
  ...rule,
  id: `r-local-${Date.now()}`,
  status: "active",
  created_at: new Date().toISOString(),
});
