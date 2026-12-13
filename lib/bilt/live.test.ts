import { describe, expect, it } from "vitest";
import {
  bookTable,
  checkAvailabilityQuery,
  checkBookRequest,
  fakeAvailability,
  fakeNearby,
  getAvailability,
  LiveCallError,
  newYorkLocal,
  searchNearby,
  toAvailability,
  toLiveMerchant,
} from "./live";
import type { BookRequest } from "./live-types";
import { McpClient } from "./mcp";

// A fake Bilt MCP. `tool` answers each tools/call with the tool's JSON data.
function fakeMcp(tool: (name: string, args: Record<string, unknown>) => unknown) {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const fn = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string) as { id?: number; method: string; params?: { name: string; arguments: Record<string, unknown> } };
    if (body.method !== "tools/call") return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: {} }), { headers: { "content-type": "application/json" } });
    calls.push({ name: body.params!.name, args: body.params!.arguments });
    const data = tool(body.params!.name, body.params!.arguments);
    const result = { content: [{ type: "text", text: JSON.stringify(data) }] };
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result }), { headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { client: new McpClient("tok", fn, "https://mcp.test/mcp"), calls };
}

// Shapes from real answers on Dec 12, 2026 (public restaurant data only).
const omnisearchData = {
  success: true,
  data: {
    merchants: [
      {
        name: "St Tropez West Village",
        merchant_catalog_id: "m1",
        description: "Wine bar",
        address: { street: "304 W 4th St", neighborhood: "West Village" },
        distance_miles: 0.1,
        phone: "212",
        offers: [{ value: "3X", value_type: "EARN_POINTS" }, { value: "70%", value_type: "REDEEM_POINTS" }],
        ranking: { why: ["similar to places this member books"] },
      },
      { name: "No id" },
    ],
  },
  model_guidance: ["long text"],
};

const availabilityData = {
  success: true,
  data: {
    available_reservations: [
      { time: "10:00 PM", raw_time: "22:00:00", raw_date: "2026-12-12", platform: "open_table", type_id: "1" },
      { time: "10:15 PM", raw_time: "22:15:00", raw_date: "2026-12-12", platform: "resy", booking_url: "https://resy.com/x" },
    ],
    platform_info: { open_table: { booking_method: "api" }, resy: { booking_method: "redirect" } },
    reservation_platform: "OpenTable",
    booking_url: "https://dinewithbilt.com/x",
    has_availability: true,
  },
};

const book: BookRequest = {
  catalogId: "m1",
  platform: "open_table",
  partySize: 2,
  date: "2026-12-12",
  time: "22:00:00",
  typeId: "1",
  confirm: true,
};

describe("searchNearby", () => {
  it("calls omnisearch with a rounded position and keeps only app fields", async () => {
    const { client, calls } = fakeMcp(() => omnisearchData);
    const answer = await searchNearby(client, 40.7371234, -74.0037999, new Date("2026-12-12T22:00:00Z"));
    expect(calls).toEqual([
      {
        name: "omnisearch",
        args: { query: "restaurants that earn Bilt points", categories: ["DINING"], latitude: 40.7371, longitude: -74.0038, page_size: 20 },
      },
    ]);
    expect(answer.merchants).toEqual([
      {
        merchant_catalog_id: "m1",
        name: "St Tropez West Village",
        address: { street: "304 W 4th St" },
        distance_miles: 0.1,
        offers: [{ value: "3X", value_type: "EARN_POINTS" }],
      },
    ]);
    expect(JSON.stringify(answer)).not.toMatch(/similar to places|phone|guidance/);
    expect(answer.simulated).toBe(false);
  });

  it("throws LiveCallError with Bilt's code when Bilt declines", async () => {
    const { client } = fakeMcp(() => ({ success: false, error_code: "RATE_LIMITED" }));
    await expect(searchNearby(client, 40.7, -74)).rejects.toMatchObject({ name: "LiveCallError", code: "RATE_LIMITED" });
    expect(new LiveCallError("x", "Y").code).toBe("Y");
  });

  it("keeps the partner flag from get_restaurant_by_name results", () => {
    expect(toLiveMerchant({ merchant_catalog_id: "a", name: "Le B.", is_dining_partner: false })?.is_dining_partner).toBe(false);
  });
});

describe("availability", () => {
  it("marks only api slots as bookable", async () => {
    const { client, calls } = fakeMcp(() => availabilityData);
    const a = await getAvailability(client, { catalogId: "m1", partySize: 2, from: "2026-12-12T22:00:00", to: "2026-12-12T23:45:00" });
    expect(calls[0].args).toEqual({ merchant_catalog_id: "m1", start_time: "2026-12-12T22:00:00", end_time: "2026-12-12T23:45:00", party_size: 2 });
    expect(a.slots.map((s) => [s.time, s.bookable])).toEqual([
      ["10:00 PM", true],
      ["10:15 PM", false],
    ]);
    expect(a.hasAvailability).toBe(true);
    expect(a.platform).toBe("OpenTable");
  });

  it("has no availability when Bilt sends no slots", () => {
    expect(toAvailability({ has_availability: true, available_reservations: [] }).hasAvailability).toBe(false);
  });

  it("checks the query", () => {
    const good = { catalogId: "m1", partySize: 2, from: "2026-12-12T20:00:00", to: "2026-12-12T23:00:00" };
    expect(checkAvailabilityQuery(good)).toBeNull();
    expect(checkAvailabilityQuery({ ...good, partySize: 0 })).toMatch(/party/);
    expect(checkAvailabilityQuery({ ...good, to: "2026-12-13T09:00:00" })).toMatch(/12 hours/);
    expect(checkAvailabilityQuery({ ...good, from: "tonight" })).toMatch(/YYYY/);
  });
});

describe("bookTable", () => {
  it("needs the member's confirm and a platform that books in the app", () => {
    expect(checkBookRequest(book)).toBeNull();
    expect(checkBookRequest({ ...book, confirm: undefined } as unknown as BookRequest)).toMatch(/confirm/);
    expect(checkBookRequest({ ...book, platform: "resy" })).toMatch(/platform/);
    expect(checkBookRequest({ ...book, partySize: 20 })).toMatch(/partySize/);
  });

  it("calls make_reservation with Bilt's field names", async () => {
    const { client, calls } = fakeMcp(() => ({ success: true, data: { confirmation: "x" } }));
    expect(await bookTable(client, book)).toEqual({ success: true, errorCode: null, message: null, simulated: false });
    expect(calls).toEqual([
      {
        name: "make_reservation",
        args: { platform: "open_table", party_size: 2, reservation_date: "2026-12-12", reservation_time: "22:00:00", merchant_catalog_id: "m1", type_id: "1" },
      },
    ]);
  });

  it("returns Bilt's decline code", async () => {
    const { client } = fakeMcp(() => ({ success: false, error_code: "SLOT_UNAVAILABLE", message: "Taken" }));
    const a = await bookTable(client, book);
    expect(a.success).toBe(false);
    expect(a.errorCode).toBe("SLOT_UNAVAILABLE");
  });
});

describe("fixtures and time", () => {
  it("gives New York local time", () => {
    expect(newYorkLocal(new Date("2026-12-12T23:05:09Z"))).toBe("2026-12-12T18:05:09");
  });

  it("gives three bookable fake slots from the next half hour", () => {
    const a = fakeAvailability(new Date("2026-12-12T23:05:00Z"));
    expect(a.slots.map((s) => s.time)).toEqual(["6:30 PM", "7:00 PM", "7:30 PM"]);
    expect(a.slots.every((s) => s.bookable)).toBe(true);
    expect(a.simulated).toBe(true);
  });

  it("marks fake nearby results as simulated", () => {
    expect(fakeNearby().simulated).toBe(true);
  });
});
