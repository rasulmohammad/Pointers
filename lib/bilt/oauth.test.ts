import { describe, expect, it, vi } from "vitest";
import { buildAuthUrl, decodeIdToken, exchangeCode, makePkce, makeState, pkceChallenge, refreshTokens } from "./oauth";
import { BILT } from "./types";

const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const jwt = (claims: Record<string, unknown>) =>
  `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;

describe("PKCE", () => {
  it("matches the RFC 7636 appendix B vector", () => {
    expect(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });

  it("makes a 64 character verifier and its challenge", () => {
    const { verifier, challenge } = makePkce();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{64}$/);
    expect(challenge).toBe(pkceChallenge(verifier));
    expect(makePkce().verifier).not.toBe(verifier);
  });

  it("makes a random base64url state", () => {
    expect(makeState()).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    expect(makeState()).not.toBe(makeState());
  });
});

describe("buildAuthUrl", () => {
  it("sets all the OAuth parameters", () => {
    const url = new URL(buildAuthUrl("st", "ch"));
    expect(`${url.origin}${url.pathname}`).toBe(BILT.authUrl);
    const p = url.searchParams;
    expect(p.get("client_id")).toBe(BILT.clientId);
    expect(p.get("response_type")).toBe("code");
    expect(p.get("scope")).toBe(BILT.scope);
    expect(p.get("redirect_uri")).toBe(BILT.redirectUri);
    expect(p.get("code_challenge")).toBe("ch");
    expect(p.get("code_challenge_method")).toBe("S256");
    expect(p.get("state")).toBe("st");
  });
});

describe("exchangeCode", () => {
  it("posts the form and maps the token answer", async () => {
    const fetchFn = vi.fn(async () =>
      jsonRes({ access_token: "at", refresh_token: "rt", expires_in: 300, refresh_expires_in: 1800, id_token: "idt" }),
    );
    const out = await exchangeCode("cd", "vf", fetchFn as unknown as typeof fetch, 1000);
    expect(out).toEqual({
      tokens: { access_token: "at", refresh_token: "rt", expires_at: 301000, refresh_expires_at: 1801000 },
      idToken: "idt",
    });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(BILT.tokenUrl);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/x-www-form-urlencoded");
    const form = new URLSearchParams(init.body as string);
    expect(Object.fromEntries(form)).toEqual({
      grant_type: "authorization_code",
      client_id: BILT.clientId,
      code: "cd",
      redirect_uri: BILT.redirectUri,
      code_verifier: "vf",
    });
  });

  it("sets refresh_expires_at to null when it is absent or 0", async () => {
    const a = await exchangeCode("c", "v", (async () => jsonRes({ access_token: "at", expires_in: 60 })) as typeof fetch, 0);
    expect(a.tokens.refresh_expires_at).toBeNull();
    expect(a.tokens.refresh_token).toBeNull();
    expect(a.idToken).toBeNull();
    const b = await exchangeCode(
      "c",
      "v",
      (async () => jsonRes({ access_token: "at", expires_in: 60, refresh_expires_in: 0 })) as typeof fetch,
      0,
    );
    expect(b.tokens.refresh_expires_at).toBeNull();
  });

  it("throws with the status and error code on failure", async () => {
    const fetchFn = (async () => jsonRes({ error: "invalid_grant", access_token: "secret" }, 400)) as typeof fetch;
    await expect(exchangeCode("c", "v", fetchFn)).rejects.toThrow(/400 invalid_grant/);
    await expect(exchangeCode("c", "v", fetchFn)).rejects.not.toThrow(/secret/);
  });
});

describe("refreshTokens", () => {
  it("keeps the old refresh token when Bilt sends no new one", async () => {
    const fetchFn = vi.fn(async () => jsonRes({ access_token: "at2", expires_in: 300 }));
    const t = await refreshTokens("old-rt", fetchFn as unknown as typeof fetch, 0);
    expect(t).toEqual({ access_token: "at2", refresh_token: "old-rt", expires_at: 300000, refresh_expires_at: null });
    const init = (fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(Object.fromEntries(new URLSearchParams(init.body as string))).toEqual({
      grant_type: "refresh_token",
      client_id: BILT.clientId,
      refresh_token: "old-rt",
    });
  });

  it("uses the new refresh token when Bilt sends one", async () => {
    const fetchFn = (async () => jsonRes({ access_token: "at2", refresh_token: "new-rt", expires_in: 300 })) as typeof fetch;
    expect((await refreshTokens("old-rt", fetchFn, 0)).refresh_token).toBe("new-rt");
  });
});

describe("decodeIdToken", () => {
  it("reads sub, email and name", () => {
    expect(decodeIdToken(jwt({ sub: "u1", email: "a@b.c", name: "Ann Lee" }))).toEqual({
      sub: "u1",
      email: "a@b.c",
      name: "Ann Lee",
    });
  });

  it("falls back to given and family name, then preferred_username", () => {
    expect(decodeIdToken(jwt({ sub: "u1", given_name: "Ann", family_name: "Lee" })).name).toBe("Ann Lee");
    expect(decodeIdToken(jwt({ sub: "u1", preferred_username: "ann" })).name).toBe("ann");
    expect(decodeIdToken(jwt({ sub: "u1" }))).toEqual({ sub: "u1", email: null, name: null });
  });

  it("throws when there is no sub", () => {
    expect(() => decodeIdToken(jwt({ email: "a@b.c" }))).toThrow(/sub/);
    expect(() => decodeIdToken("notajwt")).toThrow();
  });
});
