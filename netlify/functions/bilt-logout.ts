import { readCookie, SESSION_COOKIE } from "../../lib/bilt/cookies";
import { clearSessionCookie, getBiltRepo, logError } from "../../lib/bilt/server";

// POST /api/bilt/logout. Deletes the session and the cookie. The Bilt tokens stay until the next sign-in.
export default async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return Response.json({ error: "use POST" }, { status: 405 });
  const id = readCookie(req, SESSION_COOKIE);
  if (id) {
    try {
      await getBiltRepo().deleteSession(id);
    } catch (err) {
      logError("bilt logout", err);
    }
  }
  return Response.json({ ok: true }, { headers: { "set-cookie": clearSessionCookie() } });
};

export const config = { path: "/api/bilt/logout" };
