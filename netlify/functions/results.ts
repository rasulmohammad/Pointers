import type { ErrorResponse, ResultsResponse } from "../../lib/contract";
import { fakeResultsResponse } from "../../lib/fakes";
import { handleResults } from "../../lib/brain/handlers";
import { buildDeps, useFakeData } from "../../lib/brain/runtime";

// GET /api/results?merchant=<place id>
// Offers sent, redeemed, spend and cost for each rule and day. Totals only.
export default async (req: Request): Promise<Response> => {
  if (req.method !== "GET") {
    return Response.json({ error: "use GET" } satisfies ErrorResponse, { status: 405 });
  }
  const merchant = new URL(req.url).searchParams.get("merchant");

  if (useFakeData()) {
    if (!merchant) return Response.json({ error: "merchant is required" } satisfies ErrorResponse, { status: 400 });
    return Response.json({ ...fakeResultsResponse, merchant_id: merchant } satisfies ResultsResponse);
  }

  try {
    const result = await handleResults(buildDeps(), merchant);
    return Response.json(result.body, { status: result.status });
  } catch (err) {
    console.error("results: database error", err);
    return Response.json({ error: "database unavailable" } satisfies ErrorResponse, { status: 503 });
  }
};

export const config = { path: "/api/results" };
