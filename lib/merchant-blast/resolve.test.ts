import { describe, expect, it } from "vitest";
import type { Partner, Place } from "../contract";
import { resolveMerchant } from "./resolve";

const place = (id: string, name: string): Place => ({
  id,
  name,
  address: "1 TEST STREET, New York, NY 10014",
  lat: 40.74,
  lng: -74.0,
  cuisine: null,
  hours: null,
  health_grade: null,
  source: "test",
});

// Real names from netlify/database/migrations/0002_seed_places.sql.
const RH = place("nyc-50102230", "THE DINING ROOM / THE CHAMPAGNE & CAVIAR BAR AT RH GUESTHOUSE");
const RH_FB = place("nyc-50082564", "RH F&B MEATPACKING");
const places = [
  RH,
  RH_FB,
  place("nyc-50127380", "DO NOT DISTURB"),
  place("nyc-50108655", "STAFILI WINE CAFE"),
  place("nyc-50189089", "MARY"),
  place("nyc-50117118", "LA DEVOZIONE"),
];
const partner = (place_id: string): Pick<Partner, "place_id"> => ({ place_id });
// RH F&B MEATPACKING is not a partner.
const partners = ["nyc-50102230", "nyc-50127380", "nyc-50108655", "nyc-50189089", "nyc-50117118"].map(partner);

const winner = (name: string) => {
  const r = resolveMerchant(name, places, partners);
  return r.ok ? r.place.id : null;
};

describe("resolveMerchant", () => {
  it("finds RH Guesthouse from the console name and from the full name", () => {
    expect(winner("RH Champagne & Caviar Bar")).toBe("nyc-50102230");
    expect(winner("The Champagne and Caviar Bar at RH Guesthouse")).toBe("nyc-50102230");
    expect(winner("rh guesthouse")).toBe("nyc-50102230");
  });

  it("finds a short exact name", () => {
    expect(winner("Mary")).toBe("nyc-50189089");
    expect(winner("La Devozione")).toBe("nyc-50117118");
  });

  it("does not match on RH alone", () => {
    const r = resolveMerchant("RH", places, partners);
    expect(r.ok).toBe(false);
    expect(winner("RH")).not.toBe("nyc-50082564");
  });

  it("never picks a place that is not a partner", () => {
    expect(winner("RH F&B Meatpacking")).toBeNull();
  });

  it("gives up on an unknown or empty name and lists at most 3 candidates", () => {
    const r = resolveMerchant("Wine Bar", places, partners);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.candidates.length).toBeLessThanOrEqual(3);
    expect(winner("")).toBeNull();
    expect(winner("Pizza Palace")).toBeNull();
  });

  it("gives up when two partners are equally close", () => {
    const twins = [place("a", "CLEO"), place("b", "CLEO")];
    const r = resolveMerchant("Cleo", twins, [partner("a"), partner("b")]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.candidates.map((c) => c.id).sort()).toEqual(["a", "b"]);
  });
});
