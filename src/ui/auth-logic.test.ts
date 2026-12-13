import { describe, expect, it } from "vitest";
import { checkCreateAccount, checkLogIn, isEmail } from "./auth-logic";

describe("isEmail", () => {
  it("accepts a simple address", () => expect(isEmail("you@example.com")).toBe(true));
  it("accepts spaces around the address", () => expect(isEmail("  you@example.com ")).toBe(true));
  it("rejects no @", () => expect(isEmail("you.example.com")).toBe(false));
  it("rejects no dot after @", () => expect(isEmail("you@example")).toBe(false));
  it("rejects a space inside", () => expect(isEmail("y ou@example.com")).toBe(false));
  it("rejects empty", () => expect(isEmail("")).toBe(false));
});

describe("checkCreateAccount", () => {
  const good = { name: "Ana", email: "ana@example.com", password: "12345678" };

  it("passes good values", () => expect(checkCreateAccount(good)).toEqual({ ok: true }));

  it("needs a name", () => {
    expect(checkCreateAccount({ ...good, name: "   " })).toEqual({
      ok: false,
      errors: { name: "Enter your name." },
    });
  });

  it("needs a valid email", () => {
    expect(checkCreateAccount({ ...good, email: "ana" })).toEqual({
      ok: false,
      errors: { email: "Enter an email like you@example.com." },
    });
  });

  it("needs 8 characters or more", () => {
    expect(checkCreateAccount({ ...good, password: "1234567" })).toEqual({
      ok: false,
      errors: { password: "Use 8 characters or more." },
    });
  });

  it("reports all errors at once", () => {
    const r = checkCreateAccount({ name: "", email: "", password: "" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors)).toEqual(["name", "email", "password"]);
  });
});

describe("checkLogIn", () => {
  it("passes good values", () => expect(checkLogIn({ email: "a@b.co", password: "x" })).toEqual({ ok: true }));

  it("needs a password, any length", () => {
    expect(checkLogIn({ email: "a@b.co", password: "" })).toEqual({
      ok: false,
      errors: { password: "Enter your password." },
    });
  });

  it("needs a valid email", () => {
    expect(checkLogIn({ email: "a@b", password: "x" })).toEqual({
      ok: false,
      errors: { email: "Enter an email like you@example.com." },
    });
  });
});
