import type { ErrorResponse } from "../../lib/contract";
import { isSameOrigin } from "../../lib/bilt/server";
import { refuseOnPublicSite } from "../../lib/local-only";
import { buildDeps } from "../../lib/brain/runtime";
import { handleBlast } from "../../lib/merchant-blast/blast";

// POST /api/merchant/blast. The merchant console calls this when autopilot finds a slow hour.
// The server finds the merchant by name and texts its customers of the last 7 days a Bilt bonus.
// Works only under `netlify dev`: the route has no sign-in, so the deployed site refuses it.
// Fakes: FAKE_PLACES uses the in-memory fakes. FAKE_PHOTON sends no real text. Both stay on until set to "false".
export default async (req: Request): Promise<Response> => {
  const refused = refuseOnPublicSite();
  if (refused) return refused;
  if (req.method !== "POST") {
    return Response.json({ error: "use POST" } satisfies ErrorResponse, { status: 405 });
  }
  if (!isSameOrigin(req)) {
    return Response.json({ error: "request must come from this site" } satisfies ErrorResponse, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "body must be JSON" } satisfies ErrorResponse, { status: 400 });
  }

  try {
    const result = await handleBlast(buildDeps(), body);
    return Response.json(result.body, { status: result.status });
  } catch (err) {
    console.error("merchant-blast: database error", err instanceof Error ? err.message : err);
    return Response.json({ error: "database unavailable" } satisfies ErrorResponse, { status: 503 });
  }
};

export const config = { path: "/api/merchant/blast" };
