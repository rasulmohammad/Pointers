import { describe, expect, it } from "vitest";
import type { PlacesResponse } from "../../lib/contract";
import places from "../functions/places";

const get = (query: string) => places(new Request(`http://localhost/api/places${query}`));

describe("places function", () => {
  it("returns fake places for the area", async () => {
    const res = await get("?area=chelsea-west-village");
    expect(res.status).toBe(200);
    const body = (await res.json()) as PlacesResponse;
    expect(body.area).toBe("chelsea-west-village");
    expect(body.places.length).toBeGreaterThan(0);
    expect(body.cards.length).toBeGreaterThan(0);
    expect(body.places.some((p) => p.partner !== null)).toBe(true);
  });

  it("rejects a missing or unknown area", async () => {
    expect((await get("")).status).toBe(400);
    expect((await get("?area=midtown")).status).toBe(400);
  });

  it("returns 503 when fakes are off and there is no database", async () => {
    process.env.FAKE_PLACES = "false";
    try {
      expect((await get("?area=chelsea-west-village")).status).toBe(503);
    } finally {
      delete process.env.FAKE_PLACES;
    }
  });
});
