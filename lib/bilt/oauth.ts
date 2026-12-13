// Sign in with Bilt: OAuth 2.1 authorization code flow with PKCE (S256).
import { createHash, randomBytes } from "node:crypto";
import { BILT, type BiltIdentity, type BiltTokens } from "./types";

const b64url = (buf: Buffer): string => buf.toString("base64url");

/** Makes a PKCE verifier (64 base64url characters) and its S256 challenge. */
export function makePkce(): { verifier: string; challenge: string } {
  // 48 random bytes give exactly 64 base64url characters.
  const verifier = b64url(randomBytes(48));
  return { verifier, challenge: pkceChallenge(verifier) };
}

/** Returns base64url(SHA-256(verifier)). */
export function pkceChallenge(verifier: string): string {
  return b64url(createHash("sha256").update(verifier).digest());
}

/** Makes a random state value to stop cross-site request forgery. */
export function makeState(): string {
  return b64url(randomBytes(32));
}

/** Makes the Bilt sign-in address for the browser. */
export function buildAuthUrl(state: string, challenge: string): string {
  const url = new URL(BILT.authUrl);
  url.search = new URLSearchParams({
    client_id: BILT.clientId,
    response_type: "code",
    scope: BILT.scope,
    redirect_uri: BILT.redirectUri,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
    // No prompt=login: with it, a member who is already signed in to bilt.com lands on
    // bilt.com/rewards/neighborhood and never comes back to /callback (seen Dec 12, 2026).
  }).toString();
  return url.toString();
}

interface TokenAnswer {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  refresh_expires_in?: number;
  id_token?: string;
  error?: string;
}

async function postToken(form: Record<string, string>, fetchFn: typeof fetch): Promise<TokenAnswer> {
  const res = await fetchFn(BILT.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams(form).toString(),
  });
  let body: TokenAnswer = {};
  try {
    body = (await res.json()) as TokenAnswer;
  } catch {
    // The body is not JSON. Keep an empty answer.
  }
  if (!res.ok) {
    // Show only the status and the error code. Never show tokens.
    throw new Error(`Bilt token request failed: ${res.status} ${body.error ?? "unknown_error"}`);
  }
  if (!body.access_token) throw new Error("Bilt token answer has no access_token");
  return body;
}

function toTokens(body: TokenAnswer, now: number, oldRefresh: string | null): BiltTokens {
  return {
    access_token: body.access_token as string,
    refresh_token: body.refresh_token ?? oldRefresh,
    expires_at: now + (body.expires_in ?? 0) * 1000,
    refresh_expires_at: body.refresh_expires_in ? now + body.refresh_expires_in * 1000 : null,
  };
}

/** Changes an authorization code into tokens. */
export async function exchangeCode(
  code: string,
  verifier: string,
  fetchFn: typeof fetch = fetch,
  now = Date.now(),
): Promise<{ tokens: BiltTokens; idToken: string | null }> {
  const body = await postToken(
    {
      grant_type: "authorization_code",
      client_id: BILT.clientId,
      code,
      redirect_uri: BILT.redirectUri,
      code_verifier: verifier,
    },
    fetchFn,
  );
  return { tokens: toTokens(body, now, null), idToken: body.id_token ?? null };
}

/** Gets new tokens with a refresh token. Keeps the old refresh token if Bilt sends no new one. */
export async function refreshTokens(
  refreshToken: string,
  fetchFn: typeof fetch = fetch,
  now = Date.now(),
): Promise<BiltTokens> {
  const body = await postToken(
    { grant_type: "refresh_token", client_id: BILT.clientId, refresh_token: refreshToken },
    fetchFn,
  );
  return toTokens(body, now, refreshToken);
}

/**
 * Reads the member identity from an ID token.
 * We do not check the signature. The token comes directly from the Bilt token endpoint
 * in a server-to-server call over TLS, so no other party can change it.
 */
export function decodeIdToken(idToken: string): BiltIdentity {
  const part = idToken.split(".")[1];
  if (!part) throw new Error("ID token is not a JWT");
  const claims = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
  const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
  const sub = str(claims.sub);
  if (!sub) throw new Error("ID token has no sub");
  const fullName = [str(claims.given_name), str(claims.family_name)].filter(Boolean).join(" ") || null;
  return {
    sub,
    email: str(claims.email),
    name: str(claims.name) ?? fullName ?? str(claims.preferred_username),
  };
}

/** Asks Bilt to cancel a refresh token. Bilt then issues no new access token for it. */
export async function revokeToken(refreshToken: string, fetchFn: typeof fetch = fetch): Promise<void> {
  const res = await fetchFn(BILT.revokeUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: BILT.clientId, token: refreshToken, token_type_hint: "refresh_token" }).toString(),
  });
  if (!res.ok) throw new Error(`Bilt revoke failed with status ${res.status}`);
}
