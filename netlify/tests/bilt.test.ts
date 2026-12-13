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
    expect(view.simulated).toBe(false);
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

describe("POST /api/demo-login", () => {
  it("signs in the demo member with simulated fixture data", async () => {
    const res = await demoLogin(new Request("http://localhost/api/demo-login", { method: "POST" }));
    expect(res.status).toBe(200);
    const view = await (await me(new Request("http://localhost/api/me", { headers: { cookie: cookiesFrom(res) } }))).json();
    expect(view.member_id).toBe("web_demo");
    expect(view.simulated).toBe(true);
  });
});

describe("GET /api/me", () => {
  it("is 401 without a session", async () => {
    expect((await me(new Request("http://localhost/api/me"))).status).toBe(401);
  });
});
