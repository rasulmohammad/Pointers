import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryBiltRepo } from "../../lib/bilt/repo";
import { setBiltRepo } from "../../lib/bilt/server";
import live from "../functions/bilt-live";
import demoLogin from "../functions/demo-login";

beforeEach(() => {
  setBiltRepo(new MemoryBiltRepo());
  vi.stubEnv("BILT_TOKEN_KEY", randomBytes(32).toString("base64"));
});

afterEach(() => {
  setBiltRepo(null);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const cookiesFrom = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .filter((c) => !c.endsWith("="))
    .join("; ");

async function demoCookie(): Promise<string> {
  return cookiesFrom(await demoLogin(new Request("http://localhost/api/demo-login", { method: "POST" })));
}

const slot = { catalogId: "fake-st-tropez", platform: "open_table", partySize: 2, date: "2026-12-12", time: "22:00:00", typeId: "1" };

describe("live Bilt functions", () => {
  it("are 401 without a session", async () => {
    expect((await live(new Request("http://localhost/api/bilt/nearby?lat=40.7&lng=-74"))).status).toBe(401);
  });

  it("give fixture data to the demo account and never call Bilt", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const cookie = await demoCookie();

    const nearby = await live(new Request("http://localhost/api/bilt/nearby?lat=40.737&lng=-74.004", { headers: { cookie } }));
    expect(nearby.status).toBe(200);
    const n = await nearby.json();
    expect(n.simulated).toBe(true);
    expect(n.merchants.length).toBeGreaterThan(0);

    const avail = await live(new Request("http://localhost/api/bilt/availability?catalogId=fake-st-tropez&party=2", { headers: { cookie } }));
    expect((await avail.json()).slots).toHaveLength(3);

    const booked = await live(
      new Request("http://localhost/api/bilt/book", { method: "POST", headers: { cookie }, body: JSON.stringify({ ...slot, confirm: true }) }),
    );
    expect(await booked.json()).toMatchObject({ success: true, simulated: true });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses a booking without the member's confirm", async () => {
    const cookie = await demoCookie();
    const res = await live(new Request("http://localhost/api/bilt/book", { method: "POST", headers: { cookie }, body: JSON.stringify(slot) }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/confirm/);
  });

  it("checks inputs", async () => {
    const cookie = await demoCookie();
    expect((await live(new Request("http://localhost/api/bilt/nearby", { headers: { cookie } }))).status).toBe(400);
    expect((await live(new Request("http://localhost/api/bilt/availability?catalogId=x&party=99", { headers: { cookie } }))).status).toBe(400);
    expect((await live(new Request("http://localhost/api/bilt/book", { headers: { cookie } }))).status).toBe(405);
  });
});
