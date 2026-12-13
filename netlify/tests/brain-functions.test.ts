import { afterEach, describe, expect, it, vi } from "vitest";
import type { EventResponse, ResultsResponse, SuggestionsResponse } from "../../lib/contract";
import { signSpectrumBody } from "../../lib/brain/signature";
import event from "../functions/event";
import results from "../functions/results";
import suggestions from "../functions/suggestions";
import webhook from "../functions/photon-webhook";

// Fake mode is the default (FAKE_PLACES is not "false"). These tests check the contract shapes
// and the guards. The logic itself is tested in lib/brain/*.test.ts.

afterEach(() => vi.unstubAllEnvs());

const post = (fn: (r: Request) => Promise<Response>, body: unknown, headers: Record<string, string> = {}) =>
  fn(new Request("http://localhost/x", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers }));
const get = (fn: (r: Request) => Promise<Response>, qs = "") => fn(new Request(`http://localhost/x${qs}`));

describe("event function: member access", () => {
  it("refuses a web member without a session", async () => {
    const { MemoryBiltRepo } = await import("../../lib/bilt/repo");
    const { setBiltRepo } = await import("../../lib/bilt/server");
    setBiltRepo(new MemoryBiltRepo());
    const res = await post(event, { member_id: "web_bilt_x", place_id: "p1", kind: "near_partner", value_cents: 400 });
    setBiltRepo(null);
    expect(res.status).toBe(401);
  });
});

describe("event function (fakes)", () => {
  const good = { member_id: "m1", place_id: "p1", kind: "near_partner", value_cents: 400 };
  it("returns a nudge in the contract shape", async () => {
    const res = await post(event, good);
    expect(res.status).toBe(200);
    const body = (await res.json()) as EventResponse;
    expect(body.nudged).toBe(true);
    expect(body.offer).toMatchObject({ member_id: "m1", channel: "in_app", redeemed_at: null });
    expect(body.message).toContain("free dessert");
  });
  it("does not nudge for a visit or a low value", async () => {
    expect(((await (await post(event, { ...good, kind: "visited" })).json()) as EventResponse).nudged).toBe(false);
    expect(((await (await post(event, { ...good, value_cents: 10 })).json()) as EventResponse).reason).toBe("value_too_low");
  });
  it("guards the method and the body", async () => {
    expect((await get(event)).status).toBe(405);
    expect((await post(event, "not json")).status).toBe(400);
    expect((await post(event, { ...good, kind: "walked" })).status).toBe(400);
  });
});

describe("suggestions and results functions (fakes)", () => {
  it("echo the merchant and keep the contract shape", async () => {
    const s = (await (await get(suggestions, "?merchant=nyc-1")).json()) as SuggestionsResponse;
    expect(s.merchant_id).toBe("nyc-1");
    expect(s.suggestions[0]).toHaveProperty("expected_return_cents");
    const r = (await (await get(results, "?merchant=nyc-1")).json()) as ResultsResponse;
    expect(r.merchant_id).toBe("nyc-1");
    expect(r.rows[0]).toHaveProperty("rule_id");
  });
  it("need a merchant and the right method", async () => {
    expect((await get(suggestions)).status).toBe(400);
    expect((await get(results)).status).toBe(400);
    expect((await post(suggestions, {})).status).toBe(405);
    expect((await post(results, {})).status).toBe(405);
  });
});

describe("photon webhook function", () => {
  const payload = { event: "messages", message: { id: "1", direction: "inbound", sender: { id: "+19998887777" }, content: { type: "text", text: "STOP" } } };
  const signed = (secret: string, body: unknown, ts = String(Math.floor(Date.now() / 1000))) => {
    const raw = JSON.stringify(body);
    return { raw, headers: { "x-spectrum-timestamp": ts, "x-spectrum-signature": signSpectrumBody(secret, ts, raw) } };
  };
  it("accepts a signed delivery and rejects a bad one", async () => {
    vi.stubEnv("PHOTON_WEBHOOK_SECRET", "s3cret");
    const ok = signed("s3cret", payload);
    expect((await post(webhook, ok.raw, ok.headers)).status).toBe(200);
    const bad = signed("wrong", payload);
    expect((await post(webhook, bad.raw, bad.headers)).status).toBe(401);
    expect((await post(webhook, ok.raw)).status).toBe(400);
  });
  it("fails closed with real Photon and no secret", async () => {
    vi.stubEnv("FAKE_PHOTON", "false");
    expect((await post(webhook, payload)).status).toBe(503);
  });
  it("accepts unsigned deliveries only in fake mode", async () => {
    expect((await post(webhook, payload)).status).toBe(200);
    expect((await get(webhook)).status).toBe(405);
    expect((await post(webhook, "nope")).status).toBe(400);
  });
});
