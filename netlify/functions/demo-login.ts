import { DEMO_MEMBER_ID } from "../../lib/bilt/repo";
import { getBiltRepo, jsonError, logError, sessionCookie, SESSION_TTL_MS, syncMember } from "../../lib/bilt/server";

// POST /api/demo-login. Signs in as the demo member with fixture Bilt data, flagged simulated.
// For the deployed site, where Sign in with Bilt cannot work.
export default async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return jsonError(405, "use POST");
  try {
    const repo = getBiltRepo();
    await repo.upsertMember(DEMO_MEMBER_ID);
    await syncMember(DEMO_MEMBER_ID, repo);
    const sessionId = await repo.createSession(DEMO_MEMBER_ID, SESSION_TTL_MS);
    return Response.json({ ok: true }, { headers: { "set-cookie": sessionCookie(sessionId) } });
  } catch (err) {
    logError("demo login", err);
    return jsonError(503, "database unavailable");
  }
};

export const config = { path: "/api/demo-login" };
