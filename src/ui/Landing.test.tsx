import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Landing } from "./Landing";

describe("Landing", () => {
  const html = renderToStaticMarkup(<Landing onCreateAccount={() => {}} onLogIn={() => {}} />);

  it("shows the headline", () => {
    expect(html).toContain("Every block pays you back. See it as you walk.");
  });

  it("shows both buttons", () => {
    expect(html).toContain(">Create account</button>");
    expect(html).toContain(">Log in</button>");
  });

  it("shows the area caption", () => {
    expect(html).toContain("Chelsea and the West Village. Your route stays on your phone.");
  });
});
