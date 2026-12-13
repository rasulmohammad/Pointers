import {
  bookTable,
  checkAvailabilityQuery,
  checkBookRequest,
  fakeAvailability,
  fakeBooking,
  fakeNearby,
  getAvailability,
  LiveCallError,
  newYorkLocal,
  searchNearby,
} from "../../lib/bilt/live";
import type { BookRequest } from "../../lib/bilt/live-types";
import { McpAuthError, McpClient } from "../../lib/bilt/mcp";
import { DEMO_MEMBER_ID } from "../../lib/bilt/repo";
import {
  clearSessionCookie,
  freshAccessToken,
  getBiltRepo,
  jsonError,
  logError,
  NeedsSignInError,
  sessionMember,
  useFakeBilt,
} from "../../lib/bilt/server";

// Live Bilt calls for the member app. The member must be signed in with Bilt.
// GET  /api/bilt/nearby?lat&lng                      Restaurants that earn Bilt points near the member (omnisearch).
// GET  /api/bilt/availability?catalogId&party&from&to  Open tables (get_reservation_availability). from and to: New York time.
// POST /api/bilt/book                                 Books one table (make_reservation). Needs { confirm: true }.
// The demo account and FAKE_BILT=true use fixtures and never call Bilt.

const DEFAULT_PARTY = 2;
const DEFAULT_WINDOW_HOURS = 3;

function signInAgain(): Response {
  return Response.json({ error: "sign in with Bilt again" }, { status: 401, headers: { "set-cookie": clearSessionCookie() } });
}

async function openClient(memberId: string): Promise<McpClient> {
  const client = new McpClient(await freshAccessToken(memberId, getBiltRepo()));
  await client.initialize();
  return client;
}

export default async (req: Request): Promise<Response> => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/$/, "");
  const now = new Date();

  let memberId: string | null;
  try {
    memberId = await sessionMember(req, getBiltRepo());
  } catch (err) {
    logError("bilt live: session", err);
    return jsonError(503, "database unavailable");
  }
  if (!memberId) return jsonError(401, "not signed in");
  const fake = memberId === DEMO_MEMBER_ID || useFakeBilt();

  try {
    if (path === "/api/bilt/nearby") {
      if (req.method !== "GET") return jsonError(405, "use GET");
      const latText = url.searchParams.get("lat");
      const lngText = url.searchParams.get("lng");
      const lat = Number(latText);
      const lng = Number(lngText);
      if (!latText || !lngText || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        return jsonError(400, "lat and lng are required");
      }
      if (fake) return Response.json(fakeNearby(now));
      return Response.json(await searchNearby(await openClient(memberId), lat, lng, now));
    }

    if (path === "/api/bilt/availability") {
      if (req.method !== "GET") return jsonError(405, "use GET");
      const q = {
        catalogId: url.searchParams.get("catalogId") ?? "",
        partySize: Number(url.searchParams.get("party") ?? DEFAULT_PARTY),
        from: url.searchParams.get("from") ?? newYorkLocal(now),
        to: url.searchParams.get("to") ?? newYorkLocal(new Date(now.getTime() + DEFAULT_WINDOW_HOURS * 3_600_000)),
      };
      const problem = checkAvailabilityQuery(q);
      if (problem) return jsonError(400, problem);
      if (fake) return Response.json(fakeAvailability(now));
      return Response.json(await getAvailability(await openClient(memberId), q));
    }

    if (path === "/api/bilt/book") {
      if (req.method !== "POST") return jsonError(405, "use POST");
      let body: Partial<BookRequest>;
      try {
        body = (await req.json()) as Partial<BookRequest>;
      } catch {
        return jsonError(400, "send JSON");
      }
      const problem = checkBookRequest(body);
      if (problem) return jsonError(400, problem);
      if (fake) return Response.json(fakeBooking());
      const answer = await bookTable(await openClient(memberId), body as BookRequest);
      // A record of each real booking attempt, with no member data.
      console.info(`bilt book: ${answer.success ? "booked" : `declined ${answer.errorCode ?? ""}`}`);
      return Response.json(answer);
    }

    return jsonError(404, "not found");
  } catch (err) {
    if (err instanceof NeedsSignInError || err instanceof McpAuthError) return signInAgain();
    if (err instanceof LiveCallError) {
      const status = err.code === "RATE_LIMITED" ? 429 : 502;
      return Response.json({ error: "Bilt could not answer", code: err.code }, { status });
    }
    logError("bilt live", err);
    return jsonError(502, "Bilt could not answer");
  }
};

export const config = { path: ["/api/bilt/nearby", "/api/bilt/availability", "/api/bilt/book"] };
