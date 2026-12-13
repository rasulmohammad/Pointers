import { describe, expect, it } from "vitest";
import { TOP_PLACE_MARK_HEIGHT, TOP_PLACE_MARK_WIDTH, topPlaceMarkHtml } from "./TopPlaceMark";

describe("topPlaceMarkHtml", () => {
  it("draws a pin at the mark size, hidden from screen readers", () => {
    const html = topPlaceMarkHtml();
    expect(html).toContain('class="ui-topmark"');
    expect(html).toContain(`width="${TOP_PLACE_MARK_WIDTH}"`);
    expect(html).toContain(`height="${TOP_PLACE_MARK_HEIGHT}"`);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("ui-topmark__body");
    expect(html).toContain("ui-topmark__dot");
  });
});
