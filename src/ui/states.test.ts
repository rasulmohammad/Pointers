import { describe, expect, it } from "vitest";
import { sameOrder, transitionName } from "./ReorderList";
import { whichPlaceQuestion } from "./states";

describe("whichPlaceQuestion", () => {
  it("asks about two places", () => expect(whichPlaceQuestion(["Ruby's", "Joe's"])).toBe("Are you at Ruby's or Joe's?"));
  it("asks about three places", () =>
    expect(whichPlaceQuestion(["A", "B", "C"])).toBe("Are you at A, B or C?"));
  it("asks about one place", () => expect(whichPlaceQuestion(["A"])).toBe("Are you at A?"));
});

describe("ReorderList helpers", () => {
  const key = (x: { id: string }) => x.id;
  it("detects the same order", () => expect(sameOrder([{ id: "a" }, { id: "b" }], [{ id: "a" }, { id: "b" }], key)).toBe(true));
  it("detects a new order", () => expect(sameOrder([{ id: "a" }, { id: "b" }], [{ id: "b" }, { id: "a" }], key)).toBe(false));
  it("makes a valid CSS name", () => expect(transitionName("50012345 / x")).toBe("row-50012345___x"));
});
