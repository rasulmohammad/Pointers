import { describe, expect, it } from "vitest";
import { checkSetup, initialSetupState, normalizeUsPhone, toggleCard } from "./setup-logic";

describe("normalizeUsPhone", () => {
  it.each([
    ["212 555 0123", "+12125550123"],
    ["(212) 555-0123", "+12125550123"],
    ["+1 212-555-0123", "+12125550123"],
  ])("accepts %s", (input, out) => expect(normalizeUsPhone(input)).toBe(out));

  it.each(["555 0123", "2125550123999", "", "0 212 555 0123"])("rejects %s", (input) =>
    expect(normalizeUsPhone(input)).toBeNull(),
  );
});

describe("checkSetup", () => {
  it("starts with all opt-ins off", () => {
    expect(initialSetupState.optIns).toEqual({ location: false, offers: false, texts: false });
  });

  it("passes with texts off and drops any typed phone", () => {
    const check = checkSetup({ ...initialSetupState, cardIds: ["c1"], phoneInput: "212 555 0123" });
    expect(check).toEqual({
      ok: true,
      result: { cardIds: ["c1"], optIns: initialSetupState.optIns },
    });
  });

  it("asks for a phone when texts are on and the field is empty", () => {
    const check = checkSetup({ ...initialSetupState, optIns: { ...initialSetupState.optIns, texts: true } });
    expect(check.ok).toBe(false);
  });

  it("rejects a bad phone when texts are on", () => {
    const check = checkSetup({
      ...initialSetupState,
      optIns: { ...initialSetupState.optIns, texts: true },
      phoneInput: "555",
    });
    expect(check.ok).toBe(false);
  });

  it("returns the phone in E.164 when texts are on", () => {
    const check = checkSetup({
      ...initialSetupState,
      optIns: { location: true, offers: true, texts: true },
      phoneInput: "(212) 555-0123",
    });
    expect(check).toEqual({
      ok: true,
      result: { cardIds: [], optIns: { location: true, offers: true, texts: true }, phone: "+12125550123" },
    });
  });
});

describe("toggleCard", () => {
  it("adds and removes a card", () => {
    expect(toggleCard([], "c1")).toEqual(["c1"]);
    expect(toggleCard(["c1", "c2"], "c1")).toEqual(["c2"]);
  });
});
