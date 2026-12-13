import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryBiltRepo } from "../../lib/bilt/repo";
import { setBiltRepo } from "../../lib/bilt/server";
import callback from "../functions/bilt-callback";
import login from "../functions/bilt-login";
import logout from "../functions/bilt-logout";
import demoLogin from "../functions/demo-login";
import me from "../functions/me";

let repo: MemoryBiltRepo;

beforeEach(() => {
  repo = new MemoryBiltRepo();
  setBiltRepo(repo);
  vi.stubEnv("BILT_TOKEN_KEY", randomBytes(32).toString("base64"));
  // `netlify dev` sets NETLIFY_DEV. Fake Bilt works only there.
  vi.stubEnv("NETLIFY_DEV", "true");
});

afterEach(() => {
  setBiltRepo(null);
  vi.unstubAllEnvs();
});

/** Joins the name=value part of each Set-Cookie header into one Cookie header. */
const cookiesFrom = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .filter((c) => !c.endsWith("="))
    .join("; ");

describe("GET /api/bilt/login", () => {
  it("sends the browser to Bilt with PKCE and sets the state cookie", async () => {
    const res = await login(new Request("http://localhost:45454/api/bilt/login"));
    expect(res.status).toBe(302);
    const to = new URL(res.headers.get("location")!);
    expect(to.origin).toBe("https://www.bilt.com");
    expect(to.searchParams.get("code_challenge_method")).toBe("S256");
    expect(to.searchParams.get("redirect_uri")).toBe("http://localhost:45454/callback");
    expect(res.headers.get("set-cookie")).toMatch(/pointers_oauth=.+HttpOnly/i);
  });

  // prompt=login makes bilt.com drop the return address when the member is already signed in there.
  it("does not send prompt=login", async () => {
    const res = await login(new Request("http://localhost:45454/api/bilt/login"));
    expect(new URL(res.headers.get("location")!).searchParams.has("prompt")).toBe(false);
  });
});

describe("sign-in with FAKE_BILT", () => {
  it("login, callback, me, context, refresh and logout work end to end", async () => {
    vi.stubEnv("FAKE_BILT", "true");
    const start = await login(new Request("http://localhost:45454/api/bilt/login"));
    const cb = await callback(
      new Request(`http://localhost:45454${start.headers.get("location")}`, { headers: { cookie: cookiesFrom(start) } }),
    );
    expect(cb.status).toBe(302);
    expect(cb.headers.get("location")).toBe("/account");
    const cookie = cookiesFrom(cb);
    expect(cookie).toMatch(/pointers_session=/);

    const view = await (await me(new Request("http://localhost/api/me", { headers: { cookie } }))).json();
    expect(view.member_id).toBe("web_bilt_fake-member");
    // Fixture data, so the page shows the "Simulated data" badge.
    expect(view.simulated).toBe(true);
    expect(view.sections.length).toBeGreaterThanOrEqual(7);

    const account = await repo.getAccount("web_bilt_fake-member");
    expect(account?.access_token_enc).toMatch(/^v1\./);
    expect(account?.access_token_enc).not.toContain("fake");

    const ctx = await (await me(new Request("http://localhost/api/me/context", { headers: { cookie } }))).json();
    expect(Object.keys(ctx.data).length).toBeGreaterThan(5);

    // Just synced, so a refresh is too soon.
    const again = await me(new Request("http://localhost/api/me/refresh", { method: "POST", headers: { cookie } }));
    expect(again.status).toBe(429);

    await logout(new Request("http://localhost/api/bilt/logout", { method: "POST", headers: { cookie } }));
    expect((await me(new Request("http://localhost/api/me", { headers: { cookie } }))).status).toBe(401);
  });

  it("rejects a callback whose state does not match", async () => {
    const res = await callback(
      new Request("http://localhost:45454/callback?code=x&state=a", { headers: { cookie: "pointers_oauth=b.verifier" } }),
    );
    expect(res.headers.get("location")).toBe("/?bilt_error=state");
  });

  it("passes a Bilt error back to the landing page", async () => {
    const res = await callback(new Request("http://localhost:45454/callback?error=access_denied"));
    expect(res.headers.get("location")).toBe("/?bilt_error=access_denied");
  });
});

const demoPost = (origin = "http://localhost") =>
  demoLogin(new Request("http://localhost/api/demo-login", { method: "POST", headers: { origin, host: "localhost" } }));

describe("POST /api/demo-login", () => {
  it("signs in a new demo member with simulated fixture data", async () => {
    const res = await demoPost();
    expect(res.status).toBe(200);
    const view = await (await me(new Request("http://localhost/api/me", { headers: { cookie: cookiesFrom(res) } }))).json();
    expect(view.member_id).toMatch(/^web_demo_/);
    expect(view.simulated).toBe(true);
  });

  it("gives each visitor an own member, and one log out leaves the other signed in", async () => {
    const a = cookiesFrom(await demoPost());
    const b = cookiesFrom(await demoPost());
    const idA = (await (await me(new Request("http://localhost/api/me", { headers: { cookie: a } }))).json()).member_id;
    const idB = (await (await me(new Request("http://localhost/api/me", { headers: { cookie: b } }))).json()).member_id;
    expect(idA).not.toBe(idB);
    await logout(
      new Request("http://localhost/api/bilt/logout", { method: "POST", headers: { cookie: a, origin: "http://localhost", host: "localhost" } }),
    );
    expect((await me(new Request("http://localhost/api/me", { headers: { cookie: b } }))).status).toBe(200);
  });

  it("refuses a request from another site", async () => {
    expect((await demoPost("https://evil.example")).status).toBe(403);
    expect((await demoLogin(new Request("http://localhost/api/demo-login", { method: "POST" }))).status).toBe(403);
  });
});

describe("fake Bilt outside netlify dev", () => {
  it("is off on the deployed site, even with FAKE_BILT=true", async () => {
    vi.stubEnv("FAKE_BILT", "true");
    vi.stubEnv("NETLIFY_DEV", "");
    const res = await login(new Request("https://pointers.example/api/bilt/login"));
    expect(new URL(res.headers.get("location")!).origin).toBe("https://www.bilt.com");
  });
});

describe("GET /api/me", () => {
  it("is 401 without a session", async () => {
    expect((await me(new Request("http://localhost/api/me"))).status).toBe(401);
  });
});

/** Signs in through the fake Bilt flow and returns the session cookie. */
async function fakeSignIn(): Promise<string> {
  vi.stubEnv("FAKE_BILT", "true");
  const start = await login(new Request("http://localhost:45454/api/bilt/login"));
  const cb = await callback(
    new Request(`http://localhost:45454${start.headers.get("location")}`, { headers: { cookie: cookiesFrom(start) } }),
  );
  return cookiesFrom(cb);
}

describe("tokens live only while the member is signed in", () => {
  const MEMBER = "web_bilt_fake-member";

  it("uses a browser-session cookie, so closing the browser signs out", async () => {
    vi.stubEnv("FAKE_BILT", "true");
    const start = await login(new Request("http://localhost:45454/api/bilt/login"));
    const cb = await callback(
      new Request(`http://localhost:45454${start.headers.get("location")}`, { headers: { cookie: cookiesFrom(start) } }),
    );
    const session = cb.headers.getSetCookie().find((c) => c.startsWith("pointers_session="))!;
    expect(session).not.toMatch(/Max-Age/i);
  });

  it("log out deletes the stored tokens and every session of the member", async () => {
    const first = await fakeSignIn();
    const second = await fakeSignIn();
    expect(await repo.getAccount(MEMBER)).not.toBeNull();

    await logout(new Request("http://localhost/api/bilt/logout", { method: "POST", headers: { cookie: first } }));

    expect(await repo.getAccount(MEMBER)).toBeNull();
    expect((await me(new Request("http://localhost/api/me", { headers: { cookie: second } }))).status).toBe(401);
  });

  it("log out asks Bilt to cancel the refresh token", async () => {
    vi.stubEnv("FAKE_BILT", "false");
    const { encrypt } = await import("../../lib/bilt/crypto");
    const key = process.env.BILT_TOKEN_KEY!;
    await repo.upsertMember(MEMBER);
    await repo.upsertAccount({
      member_id: MEMBER,
      bilt_sub: "fake-member",
      email: null,
      name: null,
      access_token_enc: encrypt("access", key),
      refresh_token_enc: encrypt("refresh-123", key),
      access_expires_at: Date.now() + 60_000,
      refresh_expires_at: null,
    });
    const sid = await repo.createSession(MEMBER, 60_000);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 200 }));

    await logout(new Request("http://localhost/api/bilt/logout", { method: "POST", headers: { cookie: `pointers_session=${sid}` } }));

    const call = fetchSpy.mock.calls.find(([u]) => String(u).endsWith("/protocol/openid-connect/revoke"));
    expect(call).toBeDefined();
    expect(String(call![1]?.body)).toContain("token=refresh-123");
    expect(await repo.getAccount(MEMBER)).toBeNull();
  });

  it("deletes tokens whose sessions all expired at the next sign-in", async () => {
    await repo.upsertMember("web_bilt_old");
    await repo.upsertAccount({
      member_id: "web_bilt_old",
      bilt_sub: "old",
      email: null,
      name: null,
      access_token_enc: "v1.x",
      refresh_token_enc: null,
      access_expires_at: 0,
      refresh_expires_at: null,
    });
    await repo.createSession("web_bilt_old", -1000);

    await fakeSignIn();

    expect(await repo.getAccount("web_bilt_old")).toBeNull();
    expect(await repo.getAccount(MEMBER)).not.toBeNull();
  });
});
