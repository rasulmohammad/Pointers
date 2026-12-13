import { afterEach, describe, expect, it, vi } from "vitest";
import { saveMemberOptIn } from "./memberApi";

const BODY = { member_id: "web_1", phone: "+12125550123", opted_in_texts: true };

function jsonResponse(status: number): Response {
  return new Response(JSON.stringify({ ok: status < 400 }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("saveMemberOptIn", () => {
  it("POSTs the body as JSON to /api/member", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200));
    vi.stubGlobal("fetch", fetchMock);
    await saveMemberOptIn(BODY);
    expect(fetchMock).toHaveBeenCalledWith("/api/member", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(BODY),
    });
  });

  it("in dev, warns and resolves when the request fails, gives 404 or is not JSON", async () => {
    vi.stubEnv("DEV", true);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const answer of [
      () => Promise.reject(new TypeError("Failed to fetch")),
      () => Promise.resolve(jsonResponse(404)),
      () => Promise.resolve(new Response("<html></html>", { status: 200, headers: { "content-type": "text/html" } })),
    ]) {
      vi.stubGlobal("fetch", vi.fn(answer));
      await expect(saveMemberOptIn(BODY)).resolves.toBeUndefined();
    }
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it("throws on a non-OK answer", async () => {
    vi.stubEnv("DEV", true);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(500)));
    await expect(saveMemberOptIn(BODY)).rejects.toThrow("status 500");
  });

  it("outside dev, throws on 404 and on a failed request", async () => {
    vi.stubEnv("DEV", false);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(404)));
    await expect(saveMemberOptIn(BODY)).rejects.toThrow("status 404");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(saveMemberOptIn(BODY)).rejects.toThrow("offline");
  });
});
