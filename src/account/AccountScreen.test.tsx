import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AccountView, AgentContext } from "../../lib/bilt/types";
import { AccountScreen } from "./AccountScreen";

const noop = () => {};
const at = "2026-12-12T15:00:00Z";

const view: AccountView = {
  member_id: "m1",
  name: "Sam Rivera",
  email: "sam@example.com",
  simulated: true,
  synced_at: at,
  sections: [
    {
      id: "points",
      title: "Points and status",
      items: [{ tool: "get_points_balance", section: "points", ok: true, data: { points: 12500, tier: "Gold" }, error: null, fetched_at: at }],
    },
    {
      id: "card",
      title: "Bilt Card",
      items: [
        {
          tool: "get_card_transactions",
          section: "card",
          ok: true,
          data: { transactions: [{ merchant_name: "Joe's Pizza", amount_cents: 1250, posted_at: "2026-12-10" }] },
          error: null,
          fetched_at: at,
        },
        { tool: "get_card_statements", section: "card", ok: false, data: null, error: "Tool timed out", fetched_at: at },
      ],
    },
  ],
};

const context: AgentContext = { member: { id: "m1", name: "Sam Rivera", simulated: true }, synced_at: at, data: { get_points_balance: { points: 12500 } } };

function render(over: Partial<Parameters<typeof AccountScreen>[0]> = {}) {
  return renderToStaticMarkup(
    <AccountScreen view={view} context={context} onRefresh={noop} refreshing={false} onBack={noop} onLogOut={noop} {...over} />,
  );
}

describe("AccountScreen", () => {
  it("shows the header with name, title and back button", () => {
    const html = render();
    expect(html).toMatch(/<h1[^>]*>Your Bilt account<\/h1>/);
    expect(html).toContain("Sam Rivera");
    expect(html).toContain('aria-label="Back"');
    expect(html).toContain(">Log out</button>");
  });

  it("shows one dropdown per section with the item count", () => {
    const html = render();
    expect(html).toMatch(/Points and status<\/span><span[^>]*>1<\/span>/);
    expect(html).toMatch(/Bilt Card<\/span><span[^>]*>2<\/span>/);
    expect(html).toContain("Card transactions");
    expect(html).toContain("Joe&#x27;s Pizza");
    expect(html).toContain("$12.50");
    expect(html).toContain("12,500");
  });

  it("shows the simulated badge only for simulated data", () => {
    expect(render()).toContain("Simulated data");
    expect(render({ view: { ...view, simulated: false } })).not.toContain("Simulated data");
  });

  it("shows a failed tool's error without crashing", () => {
    const html = render();
    expect(html).toContain("Card statements");
    expect(html).toContain("Tool timed out");
  });

  it("shows the agent data and a copy button", () => {
    const html = render();
    expect(html).toContain("Data for an agent");
    expect(html).toContain("&quot;get_points_balance&quot;");
    expect(html).toContain(">Copy</button>");
  });

  it("disables Refresh while refreshing and shows a refresh error", () => {
    const html = render({ refreshing: true, refreshError: "Wait a minute before you refresh again." });
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Refreshing/);
    expect(html).toContain("Wait a minute before you refresh again.");
  });
});
