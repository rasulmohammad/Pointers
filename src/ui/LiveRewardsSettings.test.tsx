import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveRewardsSettings, maskPhone, type LiveRewardsState } from "./LiveRewardsSettings";

const noop = () => {};

function render(state: LiveRewardsState, locationBlocked = false, textsAvailable = true) {
  return renderToStaticMarkup(
    <LiveRewardsSettings
      name="Sam"
      state={state}
      onAllowLocation={noop}
      onAddPhone={noop}
      onTurnOffTexts={noop}
      onBack={noop}
      onLogOut={noop}
      locationBlocked={locationBlocked}
      textsAvailable={textsAvailable}
    />,
  );
}

describe("LiveRewardsSettings", () => {
  it("nothing allowed: shows Allow and a disabled Add phone", () => {
    const html = render({ location: "declined", phone: null, phoneAsked: true });
    expect(html).toContain("Live rewards");
    expect(html).toContain(">Allow</button>");
    expect(html).toContain("Needs location first");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Add phone<\/button>/);
    expect(html).not.toContain("Live rewards are on.");
    expect(html).toContain("Logged in as Sam");
    expect(html).toContain('aria-label="Back"');
  });

  it("location allowed, no phone: Add phone is active and Allow is gone", () => {
    const html = render({ location: "allowed", phone: null, phoneAsked: true });
    expect(html).not.toContain(">Allow</button>");
    expect(html).toMatch(/<button(?![^>]*disabled)[^>]*>Add phone<\/button>/);
    expect(html).not.toContain("Needs location first");
    expect(html).not.toContain("Live rewards are on.");
  });

  it("fully on: shows the masked number, Turn off and the success text", () => {
    const html = render({ location: "allowed", phone: "+12125550123", phoneAsked: true });
    expect(html).toContain("•••• 0123");
    expect(html).not.toContain("2125550123");
    expect(html).toContain(">Turn off</button>");
    expect(html).toContain("Live rewards are on.");
  });

  it("phone set but location off: the member can still turn texts off", () => {
    const html = render({ location: "declined", phone: "+12125550123", phoneAsked: true });
    expect(html).toContain("•••• 0123");
    expect(html).toContain(">Turn off</button>");
    expect(html).not.toContain("Live rewards are on.");
  });

  it("public site: no text messages row and no phone field", () => {
    const html = render({ location: "allowed", phone: null, phoneAsked: false }, false, false);
    expect(html).not.toContain("Text messages");
    expect(html).not.toContain("Add phone");
    expect(html).not.toContain("texts");
    expect(html).toContain("Live rewards are on.");
  });

  it("blocked: shows the browser settings help", () => {
    const html = render({ location: "declined", phone: null, phoneAsked: false }, true);
    expect(html).toContain("Your browser blocked location.");
  });
});

describe("maskPhone", () => {
  it("keeps the last 4 digits", () => expect(maskPhone("+12125550123")).toBe("•••• 0123"));
});
