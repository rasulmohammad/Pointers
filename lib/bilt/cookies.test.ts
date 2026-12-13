import { describe, expect, it } from "vitest";
import { clearCookie, OAUTH_COOKIE, readCookie, serializeCookie, SESSION_COOKIE } from "./cookies";

const req = (cookie?: string) => new Request("http://localhost/", cookie ? { headers: { cookie } } : {});

describe("readCookie", () => {
  it("finds a cookie among others", () => {
    const r = req(`a=1; ${SESSION_COOKIE}=abc%20d; ${OAUTH_COOKIE}=x.y.z`);
    expect(readCookie(r, SESSION_COOKIE)).toBe("abc d");
    expect(readCookie(r, OAUTH_COOKIE)).toBe("x.y.z");
    expect(readCookie(r, "a")).toBe("1");
  });

  it("returns null when the cookie is missing", () => {
    expect(readCookie(req(), "a")).toBeNull();
    expect(readCookie(req("ab=1"), "a")).toBeNull();
  });
});

describe("serializeCookie", () => {
  it("uses safe defaults", () => {
    expect(serializeCookie("n", "v w", { maxAgeSeconds: 60 })).toBe("n=v%20w; Max-Age=60; Path=/; SameSite=Lax; HttpOnly");
  });

  it("can turn off HttpOnly and set a path", () => {
    expect(serializeCookie("n", "v", { maxAgeSeconds: 1, httpOnly: false, path: "/api" })).toBe(
      "n=v; Max-Age=1; Path=/api; SameSite=Lax",
    );
  });

  it("clears a cookie", () => {
    expect(clearCookie("n")).toBe("n=; Max-Age=0; Path=/; SameSite=Lax; HttpOnly");
  });
});
