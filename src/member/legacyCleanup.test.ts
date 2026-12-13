import { describe, expect, it } from "vitest";
import { legacyCleanup } from "./legacyCleanup";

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

describe("legacyCleanup", () => {
  it("removes the old account and session keys", () => {
    const store = memoryStorage();
    store.setItem("pointers.member.accounts.v1", "{}");
    store.setItem("pointers.member.session.v1", "ada@example.com");
    store.setItem("pointers.other", "keep");
    expect(legacyCleanup(store)).toBe(true);
    expect(store.getItem("pointers.member.accounts.v1")).toBeNull();
    expect(store.getItem("pointers.member.session.v1")).toBeNull();
    expect(store.getItem("pointers.other")).toBe("keep");
  });

  it("returns true when only one key exists", () => {
    const store = memoryStorage();
    store.setItem("pointers.member.session.v1", "x");
    expect(legacyCleanup(store)).toBe(true);
    expect(store.length).toBe(0);
  });

  it("returns false when no old keys exist", () => {
    expect(legacyCleanup(memoryStorage())).toBe(false);
  });

  it("survives a storage that throws", () => {
    const boom = () => {
      throw new Error("blocked");
    };
    const store = { ...memoryStorage(), getItem: boom, removeItem: boom } as Storage;
    expect(legacyCleanup(store)).toBe(false);
  });

  it("returns false when there is no storage", () => {
    expect(legacyCleanup()).toBe(false);
  });
});
