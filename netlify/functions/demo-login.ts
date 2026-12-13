import { newDemoMemberId } from "../../lib/bilt/repo";
import { getBiltRepo, isSameOrigin, jsonError, logError, sessionCookie, SESSION_TTL_MS, syncMember } from "../../lib/bilt/server";

// POST /api/demo-login. Signs in as a new demo member with fixture Bilt data, flagged simulated.
// Each visitor gets an own member, so no two visitors share a phone or a session.
// For the deployed site, where Sign in with Bilt cannot work.
export default async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return jsonError(405, "use POST");
  if (!isSameOrigin(req)) return jsonError(403, "request must come from this site");
  try {
    const repo = getBiltRepo();
    const memberId = newDemoMemberId();
    await repo.upsertMember(memberId);
    await syncMember(memberId, repo);
    const sessionId = await repo.createSession(memberId, SESSION_TTL_MS);
    return Response.json({ ok: true }, { headers: { "set-cookie": sessionCookie(sessionId) } });
  } catch (err) {
    logError("demo login", err);
    return jsonError(503, "database unavailable");
  }
};

export const config = { path: "/api/demo-login" };
