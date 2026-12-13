import type { ErrorResponse } from "../../lib/contract";
import { eventLogLine, handleEvent, parseEventRequest } from "../../lib/brain/handlers";
import { checkMemberAccess } from "../../lib/bilt/server";
import { buildDeps, fakeEventResponse, useFakeData } from "../../lib/brain/runtime";

// POST /api/event. The phone says "near partner X" or "visited X".
// The server decides if it nudges, saves the offer and sends the text.
// Fakes stay on until FAKE_PLACES=false. Then it uses the database. Texts need FAKE_PHOTON=false.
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

  const denied = await checkMemberAccess(req, body);
  if (denied) {
    console.log(eventLogLine(body, denied.status, await denied.clone().json().catch(() => null)));
    return denied;
  }

  if (useFakeData()) {
    const parsed = parseEventRequest(body);
    if (typeof parsed === "string") return Response.json({ error: parsed } satisfies ErrorResponse, { status: 400 });
    return Response.json(fakeEventResponse(parsed));
  }

  try {
    const result = await handleEvent(buildDeps(), body);
    console.log(eventLogLine(body, result.status, result.body));
    return Response.json(result.body, { status: result.status });
  } catch (err) {
    console.error("event: database error", err);
    return Response.json({ error: "database unavailable" } satisfies ErrorResponse, { status: 503 });
  }
};

export const config = { path: "/api/event" };
