// The autopilot text blast: one POST /api/merchant/blast each time a boost starts during Play, and a notice with counts only.

import { afterEach, describe, expect, it, vi } from "vitest";
import type { RulesRequest } from "../../lib/contract";
import { blastNotice, makeBoostBlaster, postBlast, type BlastReply } from "./api";
import { DEMO_MERCHANT, merchantData } from "./session";

const rule: RulesRequest = {
  merchant_id: "p1",
  target_group: "nearby_slow_hour",
  offer_type: "bonus_points",
  offer_value: "300",
  offer_cost_cents: 150,
  hours: { open: "15:00", close: "17:00" },
  daily_limit: 40,
};

const reply = (patch: Partial<BlastReply> = {}): BlastReply => ({
  ok: true,
  merchant: { id: "nyc-1", name: "RH Champagne & Caviar Bar" },
  recipients: 12,
  sent: 11,
  failed: 1,
  already_sent_today: false,
  ...patch,
});

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

afterEach(() => vi.unstubAllGlobals());

describe("postBlast", () => {
  it("posts the offer and hours as JSON", async () => {
    const fetchMock = vi.fn(() => json(200, reply()));
    vi.stubGlobal("fetch", fetchMock);
    const req = { merchant_name: "RH Champagne & Caviar Bar", offer_type: "bonus_points" as const, offer_value: "300", offer_cost_cents: 150, hours: { open: "15:00", close: "17:00" } };
    await expect(postBlast(req)).resolves.toEqual(reply());
    expect(fetchMock).toHaveBeenCalledWith("/api/merchant/blast", expect.objectContaining({ method: "POST" }));
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(init.body as string)).toEqual(req);
  });

  it("throws the server error text on a non-2xx reply", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json(404, { error: "no clear match for merchant name" })));
    await expect(postBlast({ merchant_name: "x", offer_type: "discount", offer_value: "10", offer_cost_cents: 0, hours: { open: "15:00", close: "17:00" } }))
      .rejects.toThrow("no clear match for merchant name");
  });
});

describe("blast when a boost starts during Play", () => {
  it("ignores a boost that already runs when the page loads", () => {
    const fetchMock = vi.fn(() => json(200, reply()));
    vi.stubGlobal("fetch", fetchMock);
    const blast = makeBoostBlaster();
    // On load the autopilot replays the day up to a slow hour, so a boost can run at once.
    expect(blast("RH Champagne & Caviar Bar", rule)).toBeNull();
    expect(blast("RH Champagne & Caviar Bar", { ...rule, offer_value: "400" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("calls the endpoint when a boost starts after no boost, with the rule's offer and hours", async () => {
    const fetchMock = vi.fn(() => json(200, reply()));
    vi.stubGlobal("fetch", fetchMock);
    const blast = makeBoostBlaster();

    expect(blast("RH Champagne & Caviar Bar", rule)).toBeNull(); // page load
    expect(blast("RH Champagne & Caviar Bar", null)).toBeNull(); // Play starts before the slow hours
    const first = await blast("RH Champagne & Caviar Bar", rule);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/merchant/blast");
    expect(JSON.parse(init.body as string)).toEqual({
      merchant_name: "RH Champagne & Caviar Bar",
      offer_type: "bonus_points",
      offer_value: "300",
      offer_cost_cents: 150,
      hours: { open: "15:00", close: "17:00" },
    });
    expect(first?.merchantId).toBe("nyc-1");

    // A raise changes the rule with no gap: no second blast.
    expect(blast("RH Champagne & Caviar Bar", { ...rule, offer_value: "400" })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends again on the next Play (no daily limit)", async () => {
    const fetchMock = vi.fn(() => json(200, reply()));
    vi.stubGlobal("fetch", fetchMock);
    const blast = makeBoostBlaster();
    blast("RH Champagne & Caviar Bar", null);
    await blast("RH Champagne & Caviar Bar", rule);
    blast("RH Champagne & Caviar Bar", null);
    await blast("RH Champagne & Caviar Bar", rule);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("puts the error text in the notice", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json(503, { error: "texting is off" })));
    const blast = makeBoostBlaster();
    blast("RH Champagne & Caviar Bar", null);
    const out = await blast("RH Champagne & Caviar Bar", rule);
    expect(out?.notice).toBe("Text blast not sent: texting is off.");
    expect(out?.merchantId).toBeUndefined();
  });
});

describe("blast notice", () => {
  it("shows a count only", () => {
    const text = blastNotice(reply());
    expect(text).toBe("Texted 11 past customers from the last 7 days.");
    expect(text).not.toMatch(/\+?\d{7,}|@/);
  });

  it("uses the singular for one customer", () => {
    expect(blastNotice(reply({ sent: 1 }))).toBe("Texted 1 past customer from the last 7 days.");
  });

});

describe("demo merchant", () => {
  it("is RH Champagne & Caviar Bar on the sign-in screen and in the console", () => {
    expect(DEMO_MERCHANT.name).toBe("RH Champagne & Caviar Bar");
    for (const day of [1, 3, 6, 7]) expect(merchantData(day).merchant.name).toBe("RH Champagne & Caviar Bar");
  });
});
