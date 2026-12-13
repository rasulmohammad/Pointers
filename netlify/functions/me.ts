import { VAULT_MEMBER_ID } from "../../lib/bilt/vault";
import {
  clearSessionCookie,
  getBiltRepo,
  jsonError,
  logError,
  MIN_SYNC_GAP_MS,
  NeedsSignInError,
  sessionMember,
  syncMember,
} from "../../lib/bilt/server";

// GET  /api/me          The signed-in member's account view (from the database).
// POST /api/me/refresh  Reads the member's Bilt data again. At most once each 2 minutes.
// GET  /api/me/context  Compact JSON of the member's Bilt data, for an agent.
// No session: 401.
export default async (req: Request): Promise<Response> => {
  const path = new URL(req.url).pathname.replace(/\/$/, "");
  const repo = getBiltRepo();
  try {
    const memberId = await sessionMember(req, repo);
    if (!memberId) return jsonError(401, "not signed in");

    if (path === "/api/me/context") {
      if (req.method !== "GET") return jsonError(405, "use GET");
      const ctx = await repo.getAgentContext(memberId);
      return ctx ? Response.json(ctx) : jsonError(401, "not signed in");
    }

    if (path === "/api/me/refresh" && req.method !== "POST") return jsonError(405, "use POST");
    // The vault member has no Bilt tokens. Its saved copy is the data, so refresh only reads it again.
    if (path === "/api/me/refresh" && memberId !== VAULT_MEMBER_ID) {
      const view = await repo.getAccountView(memberId);
      const last = view?.synced_at ? Date.parse(view.synced_at) : 0;
      if (Date.now() - last < MIN_SYNC_GAP_MS) {
        return jsonError(429, "wait before you refresh again");
      }
      try {
        await syncMember(memberId, repo);
      } catch (err) {
        if (err instanceof NeedsSignInError) {
          return Response.json({ error: "sign in with Bilt again" }, { status: 401, headers: { "set-cookie": clearSessionCookie() } });
        }
        throw err;
      }
    }

    if (path !== "/api/me" && path !== "/api/me/refresh") return jsonError(404, "not found");
    if (path === "/api/me" && req.method !== "GET") return jsonError(405, "use GET");
    const view = await repo.getAccountView(memberId);
    return view ? Response.json(view) : jsonError(401, "not signed in");
  } catch (err) {
    logError("me", err);
    return jsonError(503, "database unavailable");
  }
};

export const config = { path: ["/api/me", "/api/me/refresh", "/api/me/context"] };
