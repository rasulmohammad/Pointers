import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CodeSignIn } from "./CodeSignIn";

const html = (step: "phone" | "code", error: string | null = null) =>
  renderToStaticMarkup(<CodeSignIn initialStep={step} onSubmit={async () => {}} onBack={() => {}} error={error} />);

describe("CodeSignIn", () => {
  it("asks for the phone number first", () => {
    const out = html("phone");
    expect(out).toContain('type="tel"');
    expect(out).toContain(">Continue</button>");
  });

  it("says it is not Bilt sign-in", () => {
    expect(html("phone")).toContain("This is not Bilt sign-in.");
  });

  it("asks for the code in a hidden field after the phone", () => {
    const out = html("code");
    expect(out).toContain('type="password"');
    expect(out).toContain(">Sign in</button>");
  });

  it("shows the error", () => {
    const out = html("code", "That code is not correct.");
    expect(out).toContain('role="alert"');
    expect(out).toContain("That code is not correct.");
  });
});
