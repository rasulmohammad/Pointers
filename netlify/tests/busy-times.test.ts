import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveBusyResponse } from "../../src/merchant/busy-times";
import busyTimes from "../functions/busy-times";

// A made-up String reply in the documented shape. Not real data.
const stringReply = (placeId: string) => ({
  envelopeVersion: 1,
  data: [
    {
      placeId,
      name: "Sample Bistro",
      address: "1 Test St",
      openStatus: "Open · Closes 10 PM",
      rating: 4.5,
      reviewCount: 120,
      popularTimes: [{ day: "Sunday", dayOfWeek: 7, hours: [{ hour: 12, typicalPct: 40 }, { hour: 13, typicalPct: 80 }] }],
      liveBusyness: { pct: 35, text: "Not too busy", day: "Sunday", hour: 13 },
    },
  ],
});

const get = (query: string) => busyTimes(new Request(`http://localhost/api/busy-times${query}`));
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.STRING_API_KEY = "test-key";
  fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    const placeId = (JSON.parse(String(init.body)) as { items: string[] }).items[0];
    return Response.json(stringReply(placeId));
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  delete process.env.STRING_API_KEY;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("busy-times function", () => {
  it("reads one place live from String with the key on the server", async () => {
    const res = await get("?placeId=ChIJ_test_place_1");
    expect(res.status).toBe(200);
    const body = (await res.json()) as LiveBusyResponse;
    expect(body.place).toMatchObject({ placeId: "ChIJ_test_place_1", name: "Sample Bistro", rating: 4.5 });
    expect(body.place.liveBusyness?.pct).toBe(35);
    expect(body.source).toMatch(/String/);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/usestring\.ai\/.*googlemaps\/place$/);
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
    expect(JSON.parse(String(init.body))).toEqual({ items: ["ChIJ_test_place_1"], popularTimes: true });
  });

  it("answers a second ask for the same place from its cache", async () => {
    await get("?placeId=ChIJ_test_place_2");
    const again = await get("?placeId=ChIJ_test_place_2");
    expect(again.headers.get("x-cache")).toBe("hit");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refuses a bad place ID without calling String", async () => {
    expect((await get("?placeId=../../x")).status).toBe(400);
    expect((await get("")).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says so when there is no String key", async () => {
    delete process.env.STRING_API_KEY;
    expect((await get("?placeId=ChIJ_test_place_3")).status).toBe(503);
  });

  it("returns 502 when String fails or does not reply", async () => {
    fetchMock.mockResolvedValueOnce(new Response("no", { status: 500 }));
    expect((await get("?placeId=ChIJ_test_place_4")).status).toBe(502);
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    expect((await get("?placeId=ChIJ_test_place_5")).status).toBe(502);
  });
});
