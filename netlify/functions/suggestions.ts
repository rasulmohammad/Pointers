import type { ErrorResponse, SuggestionsResponse } from "../../lib/contract";
import { fakeSuggestionsResponse } from "../../lib/fakes";
import { handleSuggestions } from "../../lib/brain/handlers";
import { buildDeps, useFakeData } from "../../lib/brain/runtime";

// GET /api/suggestions?merchant=<place id>
// Customer groups with a reason, an offer idea and estimated cost and return.
// Groups only. No member data leaves this function.
export default async (req: Request): Promise<Response> => {
  if (req.method !== "GET") {
    return Response.json({ error: "use GET" } satisfies ErrorResponse, { status: 405 });
  }
  const merchant = new URL(req.url).searchParams.get("merchant");

  if (useFakeData()) {
    if (!merchant) return Response.json({ error: "merchant is required" } satisfies ErrorResponse, { status: 400 });
    return Response.json({ ...fakeSuggestionsResponse, merchant_id: merchant } satisfies SuggestionsResponse);
  }

  try {
    const result = await handleSuggestions(buildDeps(), merchant);
    return Response.json(result.body, { status: result.status });
  } catch (err) {
    console.error("suggestions: database error", err);
    return Response.json({ error: "database unavailable" } satisfies ErrorResponse, { status: 503 });
  }
};

export const config = { path: "/api/suggestions" };
