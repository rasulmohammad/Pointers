import { describe, expect, it } from "vitest";
import {
  currentMemberId,
  isLiveRewardsOn,
  loadSession,
  logIn,
  logOut,
  registerAccount,
  updateLiveRewards,
} from "./authStore";

// In-memory Storage for tests. Node has no localStorage.
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => Array.from(data.keys())[i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  };
}

const ADA = { name: "Ada", email: "Ada@Example.com ", password: "hunter22" };

describe("authStore", () => {
  it("registers a new account with default live rewards and logs it in", async () => {
    const s = memoryStorage();
    const r = await registerAccount(ADA, s);
    if (!r.ok) throw new Error(r.error);
    expect(r.account.memberId).toMatch(/^web_[0-9a-f-]{36}$/);
    expect(r.account.name).toBe("Ada");
    expect(r.account.email).toBe("ada@example.com");
    expect(r.account.liveRewards).toEqual({ location: "unasked", phone: null, phoneAsked: false });
    expect(r.account).not.toHaveProperty("passwordHash");
    expect(loadSession(s)).toEqual(r.account);
  });

  it("never stores the plain password", async () => {
    const s = memoryStorage();
    await registerAccount(ADA, s);
    for (let i = 0; i < s.length; i++) {
      expect(s.getItem(s.key(i)!)).not.toContain("hunter22");
    }
    expect(s.key(0)).toMatch(/^pointers\.member\./);
  });

  it("rejects a duplicate email, case and spaces ignored", async () => {
    const s = memoryStorage();
    await registerAccount(ADA, s);
    const r = await registerAccount({ ...ADA, email: "  ADA@example.COM" }, s);
    expect(r).toEqual({ ok: false, error: "An account with this email already exists. Log in instead." });
  });

  it("logs in with the right password", async () => {
    const s = memoryStorage();
    const reg = await registerAccount(ADA, s);
    logOut(s);
    const r = await logIn(" ada@EXAMPLE.com", "hunter22", s);
    expect(r).toEqual({ ok: true, account: reg.ok && reg.account });
    expect(currentMemberId(s)).toBe(reg.ok && reg.account.memberId);
  });

  it("gives one generic error for a wrong password or an unknown email", async () => {
    const s = memoryStorage();
    await registerAccount(ADA, s);
    logOut(s);
    const wrong = { ok: false, error: "Email or password is wrong." };
    expect(await logIn("ada@example.com", "nope", s)).toEqual(wrong);
    expect(await logIn("bob@example.com", "hunter22", s)).toEqual(wrong);
    expect(loadSession(s)).toBeNull();
  });

  it("uses a different salt for each account", async () => {
    const s = memoryStorage();
    await registerAccount(ADA, s);
    await registerAccount({ ...ADA, email: "bob@example.com" }, s);
    const all = JSON.parse(s.getItem("pointers.member.accounts.v1")!) as Record<string, { passwordHash: string }>;
    expect(all["ada@example.com"].passwordHash).not.toBe(all["bob@example.com"].passwordHash);
  });

  it("keeps the session across reloads and clears it on log out", async () => {
    const s = memoryStorage();
    const reg = await registerAccount(ADA, s);
    expect(loadSession(s)).toEqual(reg.ok && reg.account);
    logOut(s);
    expect(loadSession(s)).toBeNull();
    expect(currentMemberId(s)).toBeNull();
  });

  it("returns null for broken stored data", () => {
    const s = memoryStorage();
    s.setItem("pointers.member.session.v1", "ada@example.com");
    s.setItem("pointers.member.accounts.v1", "{not json");
    expect(loadSession(s)).toBeNull();
  });

  it("updates live rewards and saves the change", async () => {
    const s = memoryStorage();
    await registerAccount(ADA, s);
    updateLiveRewards("ADA@example.com", { location: "allowed" }, s);
    const a = updateLiveRewards("ada@example.com", { phone: "+12125550123", phoneAsked: true }, s);
    expect(a.liveRewards).toEqual({ location: "allowed", phone: "+12125550123", phoneAsked: true });
    expect(loadSession(s)?.liveRewards).toEqual(a.liveRewards);
    expect(() => updateLiveRewards("bob@example.com", { phone: null }, s)).toThrow();
  });

  it("works out when live rewards are on", () => {
    expect(isLiveRewardsOn({ location: "allowed", phone: "+12125550123", phoneAsked: true })).toBe(true);
    expect(isLiveRewardsOn({ location: "allowed", phone: null, phoneAsked: true })).toBe(false);
    expect(isLiveRewardsOn({ location: "declined", phone: "+12125550123", phoneAsked: true })).toBe(false);
    expect(isLiveRewardsOn({ location: "unasked", phone: null, phoneAsked: false })).toBe(false);
  });
});
