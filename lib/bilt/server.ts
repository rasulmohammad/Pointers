// Server helpers shared by the Bilt functions in netlify/functions/.
// Bilt data always goes to the database, also when other fakes are on.

import { clearCookie, readCookie, serializeCookie, SESSION_COOKIE } from "./cookies";
import { decrypt, encrypt, readTokenKey } from "./crypto";
import { fixtureSnapshots } from "./fixtures";
import { McpAuthError, syncAccount } from "./mcp";
import { refreshTokens, revokeToken } from "./oauth";
import { isDemoMember, type BiltRepo } from "./repo";
import { createSqlBiltRepo } from "./repo-sql";
import type { BiltIdentity, BiltTokens, ToolSnapshot } from "./types";

type Env = Record<string, string | undefined>;

/**
 * FAKE_BILT=true: no call to Bilt. Sign-in and sync use fixture data.
 * Only under `netlify dev` (it sets NETLIFY_DEV), so the deployed site never signs anyone in without Bilt.
 */
export const useFakeBilt = (env: Env = process.env) => env.FAKE_BILT === "true" && env.NETLIFY_DEV === "true";

/** Longest session. The browser cookie also ends when the browser closes. */
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
/** Shortest time between two syncs of one member. */
export const MIN_SYNC_GAP_MS = 2 * 60 * 1000;

let repo: BiltRepo | null = null;
export function getBiltRepo(): BiltRepo {
  repo ??= createSqlBiltRepo();
  return repo;
}
/** Tests only. */
export function setBiltRepo(r: BiltRepo | null): void {
  repo = r;
}

/** Member id for a Bilt account. Starts with web_, so /api/member and /api/event accept it. */
export const memberIdFor = (sub: string) => `web_bilt_${sub}`;

export async function sessionMember(req: Request, r: BiltRepo = getBiltRepo()): Promise<string | null> {
  const id = readCookie(req, SESSION_COOKIE);
  return id ? r.getSessionMember(id) : null;
}

// No Max-Age: the cookie ends when the browser closes, so a closed or crashed browser must sign in again.
export const sessionCookie = (id: string) => serializeCookie(SESSION_COOKIE, id, {});
export const clearSessionCookie = () => clearCookie(SESSION_COOKIE);

export const jsonError = (status: number, error: string) => Response.json({ error }, { status });

/** True when the request comes from a page on this same site. Stops other sites from posting to us. */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("host") ?? new URL(req.url).host;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * For /api/member and /api/event. A web member id (web_...) needs the session of that same member.
 * Seeded simulated members (for example m1) have no session and stay open. Returns an error response, or null.
 */
export async function checkMemberAccess(req: Request, body: unknown, r?: BiltRepo): Promise<Response | null> {
  const id = (body as { member_id?: unknown } | null)?.member_id;
  if (typeof id !== "string" || !id.startsWith("web_")) return null;
  let signedIn: string | null;
  try {
    signedIn = await sessionMember(req, r ?? getBiltRepo());
  } catch (err) {
    logError("member access", err);
    return jsonError(503, "database unavailable");
  }
  if (!signedIn) return jsonError(401, "not signed in");
  if (signedIn !== id) return jsonError(403, "member_id does not match the session");
  return null;
}

/** Logs only the error name and the Postgres code. Never values. */
export function logError(where: string, err: unknown): void {
  const code = (err as { cause?: { code?: string } })?.cause?.code;
  console.error(`${where}:`, code ?? (err instanceof Error ? `${err.name}: ${err.message.slice(0, 120)}` : "unknown"));
}

/** Saves the member, the encrypted tokens and a new session. Returns the session id. */
export async function signInMember(
  identity: BiltIdentity,
  tokens: BiltTokens,
  r: BiltRepo = getBiltRepo(),
  env: Env = process.env,
): Promise<{ memberId: string; sessionId: string }> {
  const key = readTokenKey(env);
  const memberId = memberIdFor(identity.sub);
  await r.deleteOrphanAccounts();
  await r.upsertMember(memberId);
  await r.upsertAccount({
    member_id: memberId,
    bilt_sub: identity.sub,
    email: identity.email,
    name: identity.name,
    access_token_enc: encrypt(tokens.access_token, key),
    refresh_token_enc: tokens.refresh_token ? encrypt(tokens.refresh_token, key) : null,
    access_expires_at: tokens.expires_at,
    refresh_expires_at: tokens.refresh_expires_at,
  });
  const sessionId = await r.createSession(memberId, SESSION_TTL_MS);
  return { memberId, sessionId };
}

/**
 * Log out. Asks Bilt to cancel the refresh token, then deletes the stored tokens and
 * every session of the member. A failed cancel at Bilt does not stop the delete.
 */
export async function signOutMember(
  memberId: string,
  r: BiltRepo = getBiltRepo(),
  env: Env = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const account = await r.getAccount(memberId);
  if (account?.refresh_token_enc && !useFakeBilt(env)) {
    try {
      await revokeToken(decrypt(account.refresh_token_enc, readTokenKey(env)), fetchFn);
    } catch (err) {
      logError("bilt revoke", err);
    }
  }
  await r.signOutMember(memberId);
  await r.deleteOrphanAccounts();
}

export class NeedsSignInError extends Error {}

/**
 * Returns a usable access token for the member. Refreshes and saves the tokens when the
 * access token is about to expire. Throws NeedsSignInError when that is not possible.
 */
export async function freshAccessToken(
  memberId: string,
  r: BiltRepo = getBiltRepo(),
  env: Env = process.env,
  fetchFn: typeof fetch = fetch,
  now: Date = new Date(),
): Promise<string> {
  const account = await r.getAccount(memberId);
  if (!account) throw new NeedsSignInError("no Bilt account for this member");
  const key = readTokenKey(env);
  let access = decrypt(account.access_token_enc, key);

  if (account.access_expires_at - 60_000 < now.getTime()) {
    if (!account.refresh_token_enc) throw new NeedsSignInError("access token expired and no refresh token");
    try {
      const t = await refreshTokens(decrypt(account.refresh_token_enc, key), fetchFn);
      access = t.access_token;
      await r.upsertAccount({
        member_id: memberId,
        bilt_sub: account.bilt_sub,
        email: account.email,
        name: account.name,
        access_token_enc: encrypt(t.access_token, key),
        refresh_token_enc: t.refresh_token ? encrypt(t.refresh_token, key) : null,
        access_expires_at: t.expires_at,
        refresh_expires_at: t.refresh_expires_at,
      });
    } catch (err) {
      logError("bilt refresh", err);
      throw new NeedsSignInError("refresh failed");
    }
  }
  return access;
}

/**
 * Reads the member's Bilt data and saves it. Refreshes the access token when it is
 * about to expire. Throws NeedsSignInError when Bilt no longer accepts the tokens.
 */
export async function syncMember(
  memberId: string,
  r: BiltRepo = getBiltRepo(),
  env: Env = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<ToolSnapshot[]> {
  const now = new Date();
  if (isDemoMember(memberId) || useFakeBilt(env)) {
    const snaps = fixtureSnapshots(now);
    await r.replaceSnapshots(memberId, snaps, now.toISOString());
    return snaps;
  }

  const access = await freshAccessToken(memberId, r, env, fetchFn, now);

  try {
    const snaps = await syncAccount(access, fetchFn);
    // A sync calls at most 20 tools. Keep the saved rows of the other tools (from npm run bilt:capture).
    const kept = (await r.getSnapshots(memberId)).filter((old) => !snaps.some((s) => s.tool === old.tool));
    await r.replaceSnapshots(memberId, [...kept, ...snaps], now.toISOString());
    return snaps;
  } catch (err) {
    if (err instanceof McpAuthError) throw new NeedsSignInError("Bilt MCP returned 401");
    throw err;
  }
}
