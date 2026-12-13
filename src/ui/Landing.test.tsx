import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./components";
import { Landing, type LandingProps } from "./Landing";

const props = (over: Partial<LandingProps> = {}): LandingProps => ({
  onBilt: () => {},
  onDemo: () => {},
  onCode: () => {},
  biltAvailable: true,
  ...over,
});

type ButtonEl = ReactElement<{ children?: ReactNode; onClick?: () => void; disabled?: boolean }>;

// Walks the element tree that Landing returns and finds the Button with this label.
function findButton(node: ReactNode, label: string): ButtonEl | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findButton(child, label);
      if (hit) return hit;
    }
    return undefined;
  }
  if (!isValidElement(node)) return undefined;
  const el = node as ButtonEl;
  if (el.type === Button && el.props.children === label) return el;
  return findButton(el.props.children, label);
}

describe("Landing", () => {
  const html = renderToStaticMarkup(<Landing {...props()} />);

  it("shows the headline", () => {
    expect(html).toContain("Every block pays you back. See it as you walk.");
  });

  it("shows both buttons", () => {
    expect(html).toContain(">Continue with Bilt</button>");
    expect(html).toContain(">Try the demo account</button>");
  });

  it("has no email buttons", () => {
    expect(html).not.toContain("Create account");
    expect(html).not.toContain(">Log in<");
  });

  it("shows the area caption", () => {
    expect(html).toContain("Chelsea and the West Village. Your route stays on your phone.");
  });

  it("enables the Bilt button and hides the note when Bilt is available", () => {
    const tree = Landing(props());
    expect(findButton(tree, "Continue with Bilt")?.props.disabled).toBe(false);
    expect(html).not.toContain("Bilt sign-in works only on the local app.");
    expect(findButton(tree, "Sign in with your code")).toBeUndefined();
  });

  it("shows the code sign-in instead of Bilt when Bilt is not available", () => {
    const onCode = vi.fn();
    const tree = Landing(props({ biltAvailable: false, onCode }));
    expect(findButton(tree, "Continue with Bilt")).toBeUndefined();
    findButton(tree, "Sign in with your code")?.props.onClick?.();
    expect(onCode).toHaveBeenCalledTimes(1);
    expect(findButton(tree, "Try the demo account")?.props.disabled).toBe(false);
    expect(renderToStaticMarkup(tree)).toContain("Bilt sign-in works only on the local app.");
  });

  it("calls the handlers", () => {
    const onBilt = vi.fn();
    const onDemo = vi.fn();
    const tree = Landing(props({ onBilt, onDemo }));
    findButton(tree, "Continue with Bilt")?.props.onClick?.();
    findButton(tree, "Try the demo account")?.props.onClick?.();
    expect(onBilt).toHaveBeenCalledTimes(1);
    expect(onDemo).toHaveBeenCalledTimes(1);
  });

  it("disables both buttons when busy", () => {
    const tree = Landing(props({ busy: true }));
    expect(findButton(tree, "Continue with Bilt")?.props.disabled).toBe(true);
    expect(findButton(tree, "Try the demo account")?.props.disabled).toBe(true);
  });

  it("shows the error", () => {
    const out = renderToStaticMarkup(<Landing {...props({ error: "The demo account is not available." })} />);
    expect(out).toContain('role="alert"');
    expect(out).toContain("The demo account is not available.");
  });

  it("hides the role switch without a role handler", () => {
    expect(html).not.toContain("I run a restaurant");
  });

  it("shows the merchant button when the merchant role is picked", () => {
    const onMerchant = vi.fn();
    const onRoleChange = vi.fn();
    const tree = Landing(props({ role: "merchant", onRoleChange, onMerchant, merchantName: "Ruby's Kitchen" }));
    const out = renderToStaticMarkup(tree);
    expect(out).toContain("I run a restaurant");
    expect(out).toContain("Fill your slow hours with Bilt members.");
    expect(out).not.toContain(">Try the demo account</button>");
    findButton(tree, "Continue as Ruby's Kitchen")?.props.onClick?.();
    expect(onMerchant).toHaveBeenCalledTimes(1);
  });
});
