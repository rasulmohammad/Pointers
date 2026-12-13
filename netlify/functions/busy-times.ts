import type { ErrorResponse } from "../../lib/contract";
import { stringRows, toBusyPlace, type LiveBusyResponse } from "../../src/merchant/busy-times";

// GET /api/busy-times?placeId=<Google place ID>
// Reads one restaurant's Google Maps busy times live, through String's Google Maps add-on.
// Place data only: no member data goes to String. The String key stays on the server.
// Docs: https://docs.usestring.ai/sites/googlemaps

const STRING_PLACE_URL = "https://request.usestring.ai/v1/integrations/googlemaps/place";
const SOURCE = "Google Maps, read live with String (usestring.ai)";
/** Google changes its live reading about every few minutes. Ten minutes saves String calls. */
const CACHE_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 12_000;
const PLACE_ID = /^[A-Za-z0-9_-]{10,200}$/;

const cache = new Map<string, { at: number; body: LiveBusyResponse }>();

const error = (status: number, message: string) =>
  Response.json({ error: message } satisfies ErrorResponse, { status });

export default async (req: Request): Promise<Response> => {
  const placeId = new URL(req.url).searchParams.get("placeId") ?? "";
  if (!PLACE_ID.test(placeId)) return error(400, "placeId must be a Google place ID");

  const key = process.env.STRING_API_KEY;
  if (!key) return error(503, "String is not set up. Put STRING_API_KEY in .env.");

  const hit = cache.get(placeId);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return Response.json(hit.body, { headers: { "x-cache": "hit" } });
  }

  try {
    const res = await fetch(STRING_PLACE_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ items: [placeId], popularTimes: true }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error("busy-times: String replied", res.status, res.headers.get("x-string-refusal") ?? "");
      return error(502, `String replied ${res.status}`);
    }
    const place = toBusyPlace(stringRows(await res.json())[0] ?? {});
    if (!place || place.popularTimes.length === 0) return error(404, "Google has no busy times for this place");

    const body: LiveBusyResponse = { fetched_at: new Date().toISOString(), source: SOURCE, place };
    cache.set(placeId, { at: Date.now(), body });
    return Response.json(body, { headers: { "x-cache": "miss" } });
  } catch (err) {
    console.error("busy-times: String call failed", err);
    return error(502, "String did not reply");
  }
};

export const config = { path: "/api/busy-times" };
