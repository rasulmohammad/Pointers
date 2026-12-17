import { describe, expect, it } from "vitest";
import { currentMemberId, isLiveRewardsOn, loadLiveRewards, saveLiveRewards, setCurrentMemberId } from "./authStore";

// In-memory Storage for tests. Node has no localStorage.
function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

describe("live rewards store", () => {
  it("starts unasked and keeps choices for each member", () => {
    const s = memoryStorage();
    expect(loadLiveRewards("web_a", s)).toEqual({ location: "unasked", phone: null, phoneAsked: false });
    saveLiveRewards("web_a", { location: "allowed", phone: "+12125550123", phoneAsked: true }, s);
    expect(isLiveRewardsOn(loadLiveRewards("web_a", s))).toBe(true);
    expect(loadLiveRewards("web_b", s).location).toBe("unasked");
  });

  it("needs location only on the public site, and ignores a number saved earlier", () => {
    const s = memoryStorage();
    saveLiveRewards("web_a", { location: "allowed", phone: "+12125550123", phoneAsked: true }, s);
    const live = loadLiveRewards("web_a", s, false);
    expect(live.phone).toBeNull();
    expect(isLiveRewardsOn(live, false)).toBe(true);
    expect(isLiveRewardsOn(live, true)).toBe(false);
    expect(isLiveRewardsOn({ ...live, location: "declined" }, false)).toBe(false);
  });

  it("survives bad JSON", () => {
    const s = memoryStorage();
    s.setItem("pointers.member.live.v1.web_a", "{");
    expect(loadLiveRewards("web_a", s).location).toBe("unasked");
  });

  it("keeps the signed-in member id", () => {
    setCurrentMemberId("web_bilt_x");
    expect(currentMemberId()).toBe("web_bilt_x");
    setCurrentMemberId(null);
    expect(currentMemberId()).toBeNull();
  });
});
