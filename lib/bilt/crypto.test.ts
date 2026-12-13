import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decrypt, encrypt, readTokenKey } from "./crypto";

const key = randomBytes(32).toString("base64");

describe("encrypt and decrypt", () => {
  it("round trips text", () => {
    const enc = encrypt("hello token", key);
    expect(enc).toMatch(/^v1\.[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(enc).not.toContain("hello");
    expect(decrypt(enc, key)).toBe("hello token");
  });

  it("uses a new IV each time", () => {
    expect(encrypt("x", key)).not.toBe(encrypt("x", key));
  });

  it("fails with the wrong key", () => {
    const enc = encrypt("hello", key);
    expect(() => decrypt(enc, randomBytes(32).toString("base64"))).toThrow();
  });

  it("fails when the data was changed", () => {
    const [v, iv, tag, data] = encrypt("hello", key).split(".");
    const bad = Buffer.from(data, "base64url");
    bad[0] ^= 1;
    expect(() => decrypt([v, iv, tag, bad.toString("base64url")].join("."), key)).toThrow();
  });

  it("rejects a key that is not 32 bytes", () => {
    expect(() => encrypt("x", randomBytes(16).toString("base64"))).toThrow(/32 bytes/);
  });
});

describe("readTokenKey", () => {
  it("returns the key or throws a clear error", () => {
    expect(readTokenKey({ BILT_TOKEN_KEY: "abc" })).toBe("abc");
    expect(() => readTokenKey({})).toThrow("BILT_TOKEN_KEY is not set. Run: openssl rand -base64 32");
  });
});
