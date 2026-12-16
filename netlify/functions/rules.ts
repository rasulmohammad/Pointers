import { getDatabase } from "@netlify/database";
import type { ErrorResponse, OfferRule, RulesResponse } from "../../lib/contract";
import { refuseOnPublicSite } from "../../lib/local-only";
import { validateRule } from "../../lib/validate-rule";

// POST /api/rules. Saves an offer rule.
// Works only under `netlify dev`: the route has no sign-in, so the deployed site refuses it.
// The daily limit is stored here. The event function applies it.
export default async (req: Request): Promise<Response> => {
  const refused = refuseOnPublicSite();
  if (refused) return refused;
  if (req.method !== "POST") {
    return Response.json({ error: "use POST" } satisfies ErrorResponse, { status: 405 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "body must be JSON" } satisfies ErrorResponse, { status: 400 });
  }

  const check = validateRule(body);
  if (!check.ok) return Response.json({ error: check.error } satisfies ErrorResponse, { status: 400 });
  const r = check.rule;

  try {
    const { sql } = getDatabase();
    const [rule] = await sql<OfferRule>`
      insert into offer_rule (id, merchant_id, target_group, offer_type, offer_value, offer_cost_cents, hours, daily_limit)
      values (${`r-${crypto.randomUUID()}`}, ${r.merchant_id}, ${r.target_group}, ${r.offer_type}, ${r.offer_value},
              ${r.offer_cost_cents}, ${JSON.stringify(r.hours)}::jsonb, ${r.daily_limit})
      returning id, merchant_id, target_group, offer_type, offer_value, offer_cost_cents, hours, daily_limit, status, created_at`;
    return Response.json({ rule } satisfies RulesResponse, { status: 201 });
  } catch (err) {
    // 23503: foreign key violation, so the merchant is not a known place.
    // The driver wraps the Postgres error, so the code can be on err.cause.
    const e = err as { code?: string; cause?: { code?: string } };
    if (e.code === "23503" || e.cause?.code === "23503") {
      return Response.json({ error: "merchant_id is not a known place" } satisfies ErrorResponse, { status: 400 });
    }
    console.error("rules: database error", err);
    return Response.json({ error: "database unavailable" } satisfies ErrorResponse, { status: 503 });
  }
};

export const config = { path: "/api/rules" };
