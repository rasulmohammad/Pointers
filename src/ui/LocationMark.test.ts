import { describe, expect, it } from "vitest";
import { locationMarkHtml } from "./LocationMark";

describe("locationMarkHtml", () => {
  it("has an accessible name", () => expect(locationMarkHtml()).toContain('aria-label="You are here"'));
  it("draws the brand mark by default", () => expect(locationMarkHtml()).toContain("<svg"));
  it("draws a plain dot for the fallback", () => expect(locationMarkHtml("dot")).not.toContain("<svg"));
});
