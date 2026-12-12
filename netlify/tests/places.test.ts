import { afterEach, describe, expect, it, vi } from "vitest";
import type { PlacesResponse } from "../../lib/contract";
import { fakeCards, fakePartners, fakePlaces, fakeSpecials } from "../../lib/fakes";

// Stub database: answers each query by the table it reads.
const db = vi.hoisted(() => ({ fail: false }));
vi.mock("@netlify/database", () => ({
  getDatabase: () => ({
    sql: (strings: TemplateStringsArray) => {
      const text = strings.join("?");
      if (db.fail) return Promise.reject(new Error("connection refused"));
      if (text.includes("from partner")) return Promise.resolve(fakePartners);
      if (text.includes("from special")) return Promise.resolve(fakeSpecials);
      if (text.includes("from card")) return Promise.resolve(fakeCards);
      return Promise.resolve(fakePlaces);
    },
  }),
}));

import places from "../functions/places";

const get = (query: string) => places(new Request(`http://localhost/api/places${query}`));

afterEach(() => {
  delete process.env.FAKE_PLACES;
  db.fail = false;
});

describe("places function", () => {
  it("returns fake places by default", async () => {
    const res = await get("?area=chelsea-west-village");
    expect(res.status).toBe(200);
    const body = (await res.json()) as PlacesResponse;
    expect(body.area).toBe("chelsea-west-village");
    expect(body.places.length).toBeGreaterThan(0);
    expect(body.cards.length).toBeGreaterThan(0);
  });

  it("rejects a missing or unknown area", async () => {
    expect((await get("")).status).toBe(400);
    expect((await get("?area=midtown")).status).toBe(400);
  });

  it("joins partners and specials onto places from the database", async () => {
    process.env.FAKE_PLACES = "false";
    const body = (await (await get("?area=chelsea-west-village")).json()) as PlacesResponse;
    expect(body.places).toHaveLength(fakePlaces.length);
    expect(body.cards).toHaveLength(fakeCards.length);
    const p1 = body.places.find((p) => p.id === "p1");
    expect(p1?.partner?.bilt_points_rate).toBe(3);
    expect(body.places.find((p) => p.id === "p2")?.partner).toBeNull();
    expect(body.places.find((p) => p.id === "p5")?.specials).toHaveLength(1);
  });

  it("returns 503 when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    process.env.FAKE_PLACES = "false";
    db.fail = true;
    expect((await get("?area=chelsea-west-village")).status).toBe(503);
  });
});
