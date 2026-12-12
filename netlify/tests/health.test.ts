import { describe, expect, it } from "vitest";
import health from "../functions/health";

describe("health function", () => {
  it("returns ok as JSON", async () => {
    const response = await health(new Request("http://localhost/api/health"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ ok: true });
  });

  it("never returns environment variables", async () => {
    process.env.PHOTON_SECRET_KEY = "test-secret-value";
    const response = await health(new Request("http://localhost/api/health"));
    expect(await response.text()).not.toContain("test-secret-value");
  });
});
