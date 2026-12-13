import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryBiltRepo } from "../../lib/bilt/repo";
import { setBiltRepo } from "../../lib/bilt/server";
import { VAULT_MEMBER_ID } from "../../lib/bilt/vault";
import me from "../functions/me";
import vault from "../functions/vault";

// The saved copy of real Bilt data for the deployed site ("vault"):
// npm run bilt:vault pushes it, /api/vault/login opens it with a secret code.

const CODE = "correct-horse-42";
const SECRET = "import-secret-0123456789";
let repo: MemoryBiltRepo;

beforeEach(() => {
  repo = new MemoryBiltRepo();
  setBiltRepo(repo);
  vi.stubEnv("DEMO_VAULT_CODE", CODE);
  vi.stubEnv("DEMO_VAULT_SECRET", SECRET);
});

afterEach(() => {
  setBiltRepo(null);
  vi.unstubAllEnvs();
});

const snap = { tool: "get_loyalty_user", section: "points", ok: true, data: { points: 5 }, error: null, fetched_at: "2026-12-12T10:00:00.000Z" };

const login = (code: string, origin = "http://localhost") =>
  vault(
    new Request("http://localhost/api/vault/login", {
      method: "POST",
      headers: { origin, host: "localhost", "content-type": "application/json" },
      body: JSON.stringify({ phone: "5555550100", code }),
    }),
  );

const importReq = (method: "POST" | "DELETE", secret: string | null, body?: unknown) =>
  vault(
    new Request("http://localhost/api/vault/import", {
      method,
      headers: { ...(secret ? { authorization: `Bearer ${secret}` } : {}), "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );

const cookieOf = (res: Response) => res.headers.getSetCookie()[0].split(";")[0];
const getMe = (cookie: string) => me(new Request("http://localhost/api/me", { headers: { cookie } }));

describe("POST /api/vault/import", () => {
  it("refuses a missing or wrong secret", async () => {
    expect((await importReq("POST", null, { snapshots: [snap] })).status).toBe(401);
    expect((await importReq("POST", "wrong", { snapshots: [snap] })).status).toBe(401);
  });

  it("is off when DEMO_VAULT_SECRET is not set", async () => {
    vi.stubEnv("DEMO_VAULT_SECRET", "");
    expect((await importReq("POST", "", { snapshots: [snap] })).status).toBe(503);
  });

  it("refuses a body that is not a list of snapshots", async () => {
    expect((await importReq("POST", SECRET, { snapshots: [{ tool: 1 }] })).status).toBe(400);
    expect((await importReq("POST", SECRET, {})).status).toBe(400);
  });

  it("saves the snapshots for the vault member, as real data", async () => {
    const res = await importReq("POST", SECRET, { snapshots: [snap] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, saved: 1 });
    expect((await repo.getSnapshots(VAULT_MEMBER_ID)).map((s) => s.tool)).toEqual(["get_loyalty_user"]);
    expect(repo.members.get(VAULT_MEMBER_ID)?.simulated).toBe(false);
  });
});

describe("POST /api/vault/login", () => {
  beforeEach(async () => {
    await importReq("POST", SECRET, { snapshots: [snap] });
  });

  it("signs in with the right code and shows the saved data", async () => {
    const res = await login(CODE);
    expect(res.status).toBe(200);
    const view = await (await getMe(cookieOf(res))).json();
    expect(view.member_id).toBe(VAULT_MEMBER_ID);
    expect(view.simulated).toBe(false);
    expect(view.sections[0].items[0].data).toEqual({ points: 5 });
  });

  it("refuses a wrong code", async () => {
    expect((await login("wrong-code-123")).status).toBe(401);
  });

  it("refuses a request from another site", async () => {
    expect((await login(CODE, "https://evil.example")).status).toBe(403);
  });

  it("is off when the code is missing or shorter than 8 characters", async () => {
    vi.stubEnv("DEMO_VAULT_CODE", "1234");
    expect((await login("1234")).status).toBe(503);
    vi.stubEnv("DEMO_VAULT_CODE", "");
    expect((await login("")).status).toBe(503);
  });

  it("refresh keeps the saved copy and does not ask for a Bilt sign-in", async () => {
    const cookie = cookieOf(await login(CODE));
    const res = await me(new Request("http://localhost/api/me/refresh", { method: "POST", headers: { cookie } }));
    expect(res.status).toBe(200);
    expect((await res.json()).sections[0].items[0].data).toEqual({ points: 5 });
  });
});

describe("DELETE /api/vault/import", () => {
  it("needs the secret", async () => {
    expect((await importReq("DELETE", "wrong")).status).toBe(401);
  });

  it("deletes the saved data, the phone and every vault session", async () => {
    await importReq("POST", SECRET, { snapshots: [snap] });
    const cookie = cookieOf(await login(CODE));
    repo.members.get(VAULT_MEMBER_ID)!.phone = "+15555550100";
    const res = await importReq("DELETE", SECRET);
    expect(res.status).toBe(200);
    expect(await repo.getSnapshots(VAULT_MEMBER_ID)).toEqual([]);
    expect(repo.members.get(VAULT_MEMBER_ID)?.phone).toBeNull();
    expect((await getMe(cookie)).status).toBe(401);
  });

  it("works when nothing was saved", async () => {
    expect((await importReq("DELETE", SECRET)).status).toBe(200);
  });
});
