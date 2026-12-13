import { afterEach, describe, expect, it, vi } from "vitest";
import handler from "../functions/autopilot";

const post = (body: unknown) =>
  handler(new Request("http://x/api/autopilot", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

const situation = { restaurant: "Cookshop", hour: "4pm", menu: [], groups: [] };

afterEach(() => vi.unstubAllEnvs());

describe("autopilot function", () => {
  it("says the AI agent is off without a key", async () => {
    vi.stubEnv("FAKE_AI", "false");
    vi.stubEnv("GEMINI_API_KEY", "");
    const res = await handler(new Request("http://x/api/autopilot"));
    expect(await res.json()).toMatchObject({ ai: false });
  });

  it("refuses bad bodies", async () => {
    expect((await post("not json")).status).toBe(400);
    expect((await post({})).status).toBe(400);
    expect((await post({ situation: { restaurant: "x" } })).status).toBe(400);
    expect((await post({ situation: { ...situation, padding: "x".repeat(9000) } })).status).toBe(400);
    const put = await handler(new Request("http://x/api/autopilot", { method: "PUT" }));
    expect(put.status).toBe(405);
  });

  it("answers ok false with FAKE_AI on, so the console uses the rules", async () => {
    vi.stubEnv("FAKE_AI", "true");
    vi.stubEnv("GEMINI_API_KEY", "set-but-fake-mode");
    const res = await post({ situation });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: false, error: "AI agent is off" });
  });
});
