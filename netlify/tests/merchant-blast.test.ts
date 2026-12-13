import { describe, expect, it } from "vitest";
import blast from "../functions/merchant-blast";

// Fake mode is the default (FAKE_PLACES and FAKE_PHOTON are not "false"). No text goes out.
// The fakes have no RH Guesthouse, so these tests use the fake partner "Ruby's Kitchen (fake)".
// The send logic is tested in lib/merchant-blast/blast.test.ts.

const ORIGIN = "http://localhost";
const good = {
  merchant_name: "Ruby's Kitchen",
  offer_type: "bonus_points",
  offer_value: "400",
  offer_cost_cents: 600,
  // The function uses the real clock. These hours stay open all day.
  hours: { open: "00:00", close: "23:59" },
};
const post = (body: unknown, headers: Record<string, string> = { origin: ORIGIN }) =>
  blast(
    new Request(`${ORIGIN}/api/merchant/blast`, {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "content-type": "application/json", ...headers },
    }),
  );

describe("merchant blast function (fakes)", () => {
  it("returns counts in the contract shape", async () => {
    const res = await post(good);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      merchant: { id: "p1", name: "Ruby's Kitchen (fake)" },
      recipients: expect.any(Number),
      sent: expect.any(Number),
      failed: expect.any(Number),
      already_sent_today: expect.any(Boolean),
    });
  });

  it("gives 404 for a name with no clear match", async () => {
    const res = await post({ ...good, merchant_name: "RH" });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "no clear match for merchant name" });
  });

  it("guards the method, the origin and the body", async () => {
    expect((await blast(new Request(`${ORIGIN}/api/merchant/blast`))).status).toBe(405);
    expect((await post(good, {})).status).toBe(403);
    expect((await post(good, { origin: "https://evil.example" })).status).toBe(403);
    expect((await post("not json")).status).toBe(400);
    expect((await post({ ...good, offer_type: "cash" })).status).toBe(400);
  });
});
