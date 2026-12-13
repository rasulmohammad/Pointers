import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { checkPhoneOptIn, LocationAsk, PhoneOptIn } from "./Permissions";

const noop = () => {};

describe("LocationAsk", () => {
  const html = renderToStaticMarkup(<LocationAsk onAllow={noop} onNotNow={noop} />);

  it("shows the exact heading", () =>
    expect(html).toContain("<h1 class=\"permissions__title\">Pointers needs your location to offer you maximum rewards</h1>"));
  it("says when location is used", () => expect(html).toContain("Only while the app is open."));
  it("shows Allow and Not now", () => {
    expect(html).toMatch(/<button[^>]*>Allow<\/button>/);
    expect(html).toMatch(/<button[^>]*>Not now<\/button>/);
  });
});

describe("PhoneOptIn", () => {
  const html = renderToStaticMarkup(<PhoneOptIn onSubmit={noop} onDecline={noop} />);

  it("shows the Live rewards badge", () => expect(html).toContain(">Live rewards</span>"));
  it("shows the exact heading", () =>
    expect(html).toContain("<h1 class=\"permissions__title\">Type in your phone number to receive live rewards.</h1>"));
  it("shows the exact opt-out text", () =>
    expect(html).toMatch(
      /<button[^>]*>Don(&#x27;|')t opt in \(opting out means you will not be able to use the live rewards feature\)<\/button>/,
    ));
  it("has a labeled tel input", () => {
    expect(html).toContain(">Phone number</label>");
    expect(html).toContain('type="tel"');
    expect(html).toContain('inputMode="tel"');
    expect(html).toContain('autoComplete="tel"');
    expect(html).toContain('placeholder="212 555 0123"');
  });
  it("shows the submit button and caption", () => {
    expect(html).toMatch(/<button type="submit"[^>]*>Turn on live rewards<\/button>/);
    expect(html).toContain("US numbers only.");
  });
  it("disables both buttons while busy", () => {
    const busy = renderToStaticMarkup(<PhoneOptIn onSubmit={noop} onDecline={noop} busy />);
    expect(busy.match(/disabled=""/g)?.length).toBe(2);
  });
});

describe("checkPhoneOptIn", () => {
  it("asks for a number when empty", () =>
    expect(checkPhoneOptIn("  ")).toEqual({ ok: false, error: "Add a phone number, or choose Don't opt in." }));
  it("rejects a short number", () =>
    expect(checkPhoneOptIn("555 0123")).toEqual({
      ok: false,
      error: "Enter a 10-digit US phone number, for example 212 555 0123.",
    }));
  it("returns E.164", () => expect(checkPhoneOptIn("(212) 555-0123")).toEqual({ ok: true, phone: "+12125550123" }));
});
