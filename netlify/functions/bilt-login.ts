import { OAUTH_COOKIE, serializeCookie } from "../../lib/bilt/cookies";
import { buildAuthUrl, makePkce, makeState } from "../../lib/bilt/oauth";
import { useFakeBilt } from "../../lib/bilt/server";

// GET /api/bilt/login. Starts Sign in with Bilt.
// Keeps the PKCE verifier and the state in a short cookie, then sends the browser to bilt.com.
// FAKE_BILT=true: skips bilt.com and goes straight to /callback.
export default async (_req: Request): Promise<Response> => {
  const { verifier, challenge } = makePkce();
  const state = makeState();
  const location = useFakeBilt() ? `/callback?code=fake&state=${state}` : buildAuthUrl(state, challenge);
  const headers = new Headers({ location, "cache-control": "no-store" });
  headers.append("set-cookie", serializeCookie(OAUTH_COOKIE, `${state}.${verifier}`, { maxAgeSeconds: 600 }));
  return new Response(null, { status: 302, headers });
};

export const config = { path: "/api/bilt/login" };
