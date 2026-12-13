import { describe, expect, it } from "vitest";
import { TOP_PLACE_MARK_SIZE, topPlaceMarkHtml } from "./TopPlaceMark";

describe("topPlaceMarkHtml", () => {
  it("draws a star at the mark size, hidden from screen readers", () => {
    const html = topPlaceMarkHtml();
    expect(html).toContain('class="ui-topmark"');
    expect(html).toContain(`width="${TOP_PLACE_MARK_SIZE}"`);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("<path d=");
  });
  it("marks a closed place", () => {
    expect(topPlaceMarkHtml(true)).toContain("ui-topmark--closed");
  });
});
