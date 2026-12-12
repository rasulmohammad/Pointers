import type { ErrorResponse, PlacesResponse } from "../../lib/contract";
import { fakePlacesResponse } from "../../lib/fakes";

const AREAS = ["chelsea-west-village"];

// GET /api/places?area=chelsea-west-village
// Returns every place in the area. Never takes a position: the phone ranks places itself.
// Fakes stay on until the database exists. Set FAKE_PLACES=false to turn them off.
export default async (req: Request): Promise<Response> => {
  const area = new URL(req.url).searchParams.get("area");
  if (!area || !AREAS.includes(area)) {
    return Response.json({ error: `area must be one of ${AREAS.join(", ")}` } satisfies ErrorResponse, {
      status: 400,
    });
  }

  if (process.env.FAKE_PLACES !== "false") {
    const response: PlacesResponse = { ...fakePlacesResponse, area, generated_at: new Date().toISOString() };
    return Response.json(response);
  }

  return Response.json({ error: "database not set up yet" } satisfies ErrorResponse, { status: 503 });
};

export const config = { path: "/api/places" };
