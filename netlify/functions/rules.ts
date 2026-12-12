import type { ErrorResponse, RulesResponse } from "../../lib/contract";
import { validateRule } from "../../lib/validate-rule";

// POST /api/rules. Saves an offer rule.
// Not saved yet: the database comes after Netlify DB is set up.
// The daily limit is stored here. The event function applies it.
export default async (req: Request): Promise<Response> => {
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

  const response: RulesResponse = {
    rule: {
      ...check.rule,
      id: `r-${crypto.randomUUID()}`,
      status: "active",
      created_at: new Date().toISOString(),
    },
  };
  return Response.json(response, { status: 201 });
};

export const config = { path: "/api/rules" };
