import { readCookie, SESSION_COOKIE } from "../../lib/bilt/cookies";
import { clearSessionCookie, getBiltRepo, logError, signOutMember } from "../../lib/bilt/server";

// POST /api/bilt/logout. Cancels the Bilt refresh token, deletes the stored Bilt tokens
// and every session of the member, and clears the cookie. The next visit needs a new Bilt sign-in.
export default async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return Response.json({ error: "use POST" }, { status: 405 });
  const id = readCookie(req, SESSION_COOKIE);
  if (id) {
    try {
      const repo = getBiltRepo();
      const memberId = await repo.getSessionMember(id);
      if (memberId) await signOutMember(memberId, repo);
      else await repo.deleteSession(id);
    } catch (err) {
      logError("bilt logout", err);
    }
  }
  return Response.json({ ok: true }, { headers: { "set-cookie": clearSessionCookie() } });
};

export const config = { path: "/api/bilt/logout" };
