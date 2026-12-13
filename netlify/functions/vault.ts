import { getBiltRepo, isSameOrigin, jsonError, logError, sessionCookie, SESSION_TTL_MS } from "../../lib/bilt/server";
import { parseSnapshots, readSecret, secretMatches, VAULT_MEMBER_ID } from "../../lib/bilt/vault";

// The saved copy of real Bilt data, for the deployed site (see lib/bilt/vault.ts).
// POST   /api/vault/login   { phone, code }  Opens the copy when code equals DEMO_VAULT_CODE. The phone is not used or kept.
// POST   /api/vault/import  { snapshots }    Bearer DEMO_VAULT_SECRET. Replaces the saved copy.
// DELETE /api/vault/import                  Bearer DEMO_VAULT_SECRET. Deletes the copy, the phone and all vault sessions.
const WRONG_CODE_DELAY_MS = 1000;

export default async (req: Request): Promise<Response> => {
  const path = new URL(req.url).pathname.replace(/\/$/, "");
  try {
    if (path === "/api/vault/login") return await login(req);
    if (path === "/api/vault/import") return await importCopy(req);
    return jsonError(404, "not found");
  } catch (err) {
    logError("vault", err);
    return jsonError(503, "database unavailable");
  }
};

async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = (await req.json()) as unknown;
    return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function login(req: Request): Promise<Response> {
  if (req.method !== "POST") return jsonError(405, "use POST");
  if (!isSameOrigin(req)) return jsonError(403, "request must come from this site");
  const code = readSecret("DEMO_VAULT_CODE");
  if (!code) return jsonError(503, "demo sign-in is not set up");
  if (!secretMatches((await body(req)).code, code)) {
    // Slows down guessing.
    await new Promise((r) => setTimeout(r, WRONG_CODE_DELAY_MS));
    return jsonError(401, "That code is not correct.");
  }
  const repo = getBiltRepo();
  await repo.upsertMember(VAULT_MEMBER_ID);
  const sessionId = await repo.createSession(VAULT_MEMBER_ID, SESSION_TTL_MS);
  return Response.json({ ok: true }, { headers: { "set-cookie": sessionCookie(sessionId) } });
}

async function importCopy(req: Request): Promise<Response> {
  if (req.method !== "POST" && req.method !== "DELETE") return jsonError(405, "use POST or DELETE");
  const secret = readSecret("DEMO_VAULT_SECRET");
  if (!secret) return jsonError(503, "import is not set up");
  const auth = req.headers.get("authorization") ?? "";
  if (!secretMatches(auth.replace(/^Bearer /, ""), secret)) return jsonError(401, "wrong secret");

  const repo = getBiltRepo();
  if (req.method === "DELETE") {
    await repo.deleteMemberData(VAULT_MEMBER_ID);
    return Response.json({ ok: true });
  }
  const snaps = parseSnapshots((await body(req)).snapshots);
  if (!snaps) return jsonError(400, "snapshots must be a list of saved tool results");
  await repo.upsertMember(VAULT_MEMBER_ID);
  await repo.replaceSnapshots(VAULT_MEMBER_ID, snaps, new Date().toISOString());
  return Response.json({ ok: true, saved: snaps.length });
}

export const config = { path: ["/api/vault/login", "/api/vault/import"] };
