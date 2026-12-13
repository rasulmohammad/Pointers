import { describe, expect, it } from "vitest";
import type { Place } from "./contract";
import {
  matchAll,
  matchPartner,
  nameLikeness,
  normalizeAddress,
  normalizeName,
  parseCsv,
  partnersToSql,
  reviewMarkdown,
} from "./partner-match";

const place = (id: string, name: string, address: string): Place => ({
  id, name, address, lat: 40.73, lng: -74.0, cuisine: null, hours: null, health_grade: null, source: "test",
});

// Shaped like the NYC data: upper case, "9 AVENUE", "WEST 10 STREET".
const places: Place[] = [
  place("nyc-1", "JOE COFFEE", "141 WAVERLY PLACE, New York, NY 10014"),
  place("nyc-2", "JOE COFFEE", "405 WEST 23 STREET, New York, NY 10011"),
  place("nyc-3", "BUVETTE", "42 GROVE STREET, New York, NY 10014"),
  place("nyc-4", "FAMOUS JOE'S PIZZA", "7 CARMINE STREET, New York, NY 10014"),
  place("nyc-5", "CAFÉ CLUNY", "284 WEST 12 STREET, New York, NY 10014"),
  place("nyc-6", "MOMOYA CHELSEA", "185 7 AVENUE, New York, NY 10011"),
];

describe("parseCsv", () => {
  it("reads quoted fields, commas and CRLF", () => {
    const rows = parseCsv('name,address,perk\r\n"Joe Coffee","141 Waverly Pl, New York","Free ""extra"" shot"\r\n\r\nBuvette,,\n');
    expect(rows).toEqual([
      { name: "Joe Coffee", address: "141 Waverly Pl, New York", perk: 'Free "extra" shot' },
      { name: "Buvette", address: "", perk: "" },
    ]);
  });

  it("lower-cases and trims headers", () => {
    expect(parseCsv(" Name , Address\nA,B")).toEqual([{ name: "A", address: "B" }]);
  });
});

describe("normalizing", () => {
  it("names: case, accents, &, apostrophes, stop words", () => {
    expect(normalizeName("Café Cluny")).toBe(normalizeName("CAFE CLUNY"));
    expect(normalizeName("The Joe's Pizza Restaurant")).toBe("joes pizza");
    expect(normalizeName("Salt & Pepper")).toBe("salt and pepper");
  });

  it("addresses: short and long street forms are equal", () => {
    expect(normalizeAddress("405 W 23rd St, New York, NY")).toEqual(normalizeAddress("405 WEST 23 STREET, New York, NY 10011"));
    expect(normalizeAddress("185 Seventh Ave.")).toEqual(normalizeAddress("185 7 AVENUE"));
    expect(normalizeAddress("Grove Street")).toBeNull();
  });

  it("name likeness is 1 for equal names and low for different ones", () => {
    expect(nameLikeness("Buvette", "BUVETTE")).toBe(1);
    expect(nameLikeness("Buvette", "MOMOYA CHELSEA")).toBeLessThan(0.3);
  });
});

describe("matchPartner", () => {
  const rate = { bilt_points_rate: "3" };

  it("matches on the same address even when the name differs a little", () => {
    const r = matchPartner({ name: "Joe's Pizza", address: "7 Carmine St", ...rate }, places);
    expect(r.status).toBe("matched");
    expect(r.place?.id).toBe("nyc-4");
  });

  it("uses the address to pick between two places with the same name", () => {
    const r = matchPartner({ name: "Joe Coffee", address: "405 W 23rd St", ...rate }, places);
    expect(r.place?.id).toBe("nyc-2");
  });

  it("sends a shared name with no address to review, with both candidates", () => {
    const r = matchPartner({ name: "Joe Coffee", ...rate }, places);
    expect(r.status).toBe("review");
    expect(r.candidates.map((c) => c.place.id).sort()).toEqual(["nyc-1", "nyc-2"]);
  });

  it("matches a unique name with no address", () => {
    const r = matchPartner({ name: "Café Cluny", ...rate }, places);
    expect(r.status).toBe("matched");
    expect(r.place?.id).toBe("nyc-5");
  });

  it("reports no match for an unknown place", () => {
    expect(matchPartner({ name: "Le Bernardin", address: "155 W 51st St", ...rate }, places).status).toBe("no_match");
  });

  it("reports no match when the best name is only a weak likeness", () => {
    const r = matchPartner({ name: "Joe's Place", address: "1 Nowhere St", ...rate }, places);
    expect(r.status).toBe("no_match");
    expect(r.candidates.length).toBeGreaterThan(0);
  });

  it("never invents a rate: a match with no rate goes to review", () => {
    const r = matchPartner({ name: "Buvette" }, places);
    expect(r.status).toBe("review");
    expect(r.note).toMatch(/no bilt_points_rate/);
    expect(r.partner).toBeNull();
  });

  it("accepts 4x and rejects a rate outside 1 to 10", () => {
    expect(matchPartner({ name: "Buvette", bilt_points_rate: "4" }, places).status).toBe("matched");
    expect(matchPartner({ name: "Buvette", bilt_points_rate: "11" }, places).status).toBe("review");
    expect(matchPartner({ name: "Buvette", bilt_points_rate: "0.5" }, places).status).toBe("review");
  });

  it("place_id forces a match, and an unknown place_id goes to review", () => {
    expect(matchPartner({ name: "anything", place_id: "nyc-1", ...rate }, places).place?.id).toBe("nyc-1");
    expect(matchPartner({ name: "anything", place_id: "nyc-99", ...rate }, places).status).toBe("review");
  });

  it("builds the partner row: confirmed defaults to no", () => {
    const r = matchPartner({ name: "Buvette", bilt_points_rate: "2", perk: "Free dessert", perk_value_cents: "600", accepts_bilt_cash: "yes" }, places);
    expect(r.partner).toEqual({
      place_id: "nyc-3", bilt_points_rate: 2, perk: "Free dessert", perk_value_cents: 600,
      accepts_bilt_cash: true, confirmed: false, source_url: null,
    });
  });
});

describe("matchAll", () => {
  it("sends a second row for the same place to review", () => {
    const rs = matchAll([{ name: "Buvette", bilt_points_rate: "2" }, { name: "Buvette NYC", bilt_points_rate: "3" }], places);
    expect(rs.map((r) => r.status)).toEqual(["matched", "review"]);
  });
});

describe("output", () => {
  it("SQL escapes quotes and skips existing partners", () => {
    const sql = partnersToSql([
      { place_id: "nyc-4", bilt_points_rate: 3, perk: "Joe's slice", perk_value_cents: 0, accepts_bilt_cash: false, confirmed: true, source_url: null },
    ]);
    expect(sql).toContain("('nyc-4', 3, 'Joe''s slice', 0, false, true, null)");
    expect(sql).toMatch(/on conflict \(place_id\) do nothing;\n$/);
  });

  it("review file lists candidates for unsure rows", () => {
    const md = reviewMarkdown(matchAll([{ name: "Joe Coffee", bilt_points_rate: "1" }], places));
    expect(md).toContain("Review: 1");
    expect(md).toContain("candidate nyc-1");
  });
});
