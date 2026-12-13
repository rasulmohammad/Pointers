import { clearCookie, OAUTH_COOKIE, readCookie } from "../../lib/bilt/cookies";
import { decodeIdToken, exchangeCode } from "../../lib/bilt/oauth";
import { logError, sessionCookie, signInMember, syncMember, useFakeBilt } from "../../lib/bilt/server";
import type { BiltIdentity, BiltTokens } from "../../lib/bilt/types";

// GET /callback. Bilt sends the browser here after sign-in.
// Bilt accepts only http://localhost:45454/callback, so this works only under `netlify dev --port 45454`.
// Swaps the code for tokens, saves the member, starts a session, reads the Bilt data, then opens the app (the location step).

const back = (reason: string, extra?: string) => {
  const headers = new Headers({ location: `/?bilt_error=${encodeURIComponent(reason)}`, "cache-control": "no-store" });
  headers.append("set-cookie", clearCookie(OAUTH_COOKIE));
  if (extra) headers.append("set-cookie", extra);
  return new Response(null, { status: 302, headers });
};

export default async (req: Request): Promise<Response> => {
  const url = new URL(req.url);
  if (url.searchParams.get("error")) return back(url.searchParams.get("error") ?? "denied");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const saved = readCookie(req, OAUTH_COOKIE);
  const [savedState, verifier] = saved?.split(".") ?? [];
  if (!code || !state || !savedState || !verifier || state !== savedState) return back("state");

  let identity: BiltIdentity;
  let tokens: BiltTokens;
  try {
    if (useFakeBilt()) {
      identity = { sub: "fake-member", email: null, name: "Fake Bilt member" };
      tokens = { access_token: "fake", refresh_token: null, expires_at: Date.now() + 15 * 60_000, refresh_expires_at: null };
    } else {
      const result = await exchangeCode(code, verifier);
      tokens = result.tokens;
      // Keycloak access tokens are JWTs with the same `sub`. Use them when Bilt sends no id token.
      identity = decodeIdToken(result.idToken ?? tokens.access_token);
    }
  } catch (err) {
    logError("bilt callback: token", err);
    return back("token");
  }

  let memberId: string;
  let sessionId: string;
  try {
    ({ memberId, sessionId } = await signInMember(identity, tokens));
  } catch (err) {
    logError("bilt callback: save", err);
    return back("save");
  }

  // A failed sync must not block sign-in. The account page has a Refresh button.
  try {
    await syncMember(memberId);
  } catch (err) {
    logError("bilt callback: sync", err);
  }

  const headers = new Headers({ location: "/", "cache-control": "no-store" });
  headers.append("set-cookie", clearCookie(OAUTH_COOKIE));
  headers.append("set-cookie", sessionCookie(sessionId));
  return new Response(null, { status: 302, headers });
};

export const config = { path: "/callback" };
