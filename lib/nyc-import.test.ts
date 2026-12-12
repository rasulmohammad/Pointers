import { describe, expect, it } from "vitest";
import { inBox, placesToSql, rowsToPlaces, type InspectionRow } from "./nyc-import";

const base: InspectionRow = {
  camis: "1",
  dba: "JOE'S   PIZZA",
  building: "7",
  street: "CARMINE  STREET",
  zipcode: "10014",
  cuisine_description: "Pizza",
  latitude: "40.7305",
  longitude: "-74.0021",
};

describe("rowsToPlaces", () => {
  it("keeps one place for each restaurant", () => {
    const rows = [
      { ...base, inspection_date: "2025-01-01T00:00:00.000" },
      { ...base, inspection_date: "2026-01-01T00:00:00.000" },
      { ...base, camis: "2", inspection_date: "2026-01-01T00:00:00.000" },
    ];
    expect(rowsToPlaces(rows).map((p) => p.id)).toEqual(["nyc-1", "nyc-2"]);
  });

  it("keeps the newest grade, even when the newest row has no grade", () => {
    const rows = [
      { ...base, inspection_date: "2024-01-01T00:00:00.000", grade: "B", grade_date: "2024-01-01T00:00:00.000" },
      { ...base, inspection_date: "2025-06-01T00:00:00.000", grade: "A", grade_date: "2025-06-01T00:00:00.000" },
      { ...base, inspection_date: "2026-03-01T00:00:00.000" },
    ];
    expect(rowsToPlaces(rows)[0].health_grade).toBe("A");
  });

  it("uses null when the restaurant was never graded", () => {
    expect(rowsToPlaces([base])[0].health_grade).toBeNull();
  });

  it("drops rows with missing or zero coordinates", () => {
    const rows = [
      { ...base, camis: "a", latitude: undefined, longitude: undefined },
      { ...base, camis: "b", latitude: "0", longitude: "0" },
      { ...base, camis: "c" },
    ];
    expect(rowsToPlaces(rows).map((p) => p.id)).toEqual(["nyc-c"]);
  });

  it("cleans extra spaces in name and address", () => {
    const p = rowsToPlaces([base])[0];
    expect(p.name).toBe("JOE'S PIZZA");
    expect(p.address).toBe("7 CARMINE STREET, New York, NY 10014");
    expect(p.hours).toBeNull();
  });
});

describe("placesToSql", () => {
  it("escapes quotes and writes null for missing values", () => {
    const sql = placesToSql(rowsToPlaces([{ ...base, cuisine_description: undefined }]));
    expect(sql).toContain("'JOE''S PIZZA'");
    expect(sql).toContain("40.7305, -74.0021, null, null, null,");
    expect(sql).toMatch(/on conflict \(id\) do nothing;\n$/);
  });
});

describe("inBox", () => {
  it("accepts Chelsea Market and rejects Times Square", () => {
    expect(inBox(40.7424, -74.0061)).toBe(true);
    expect(inBox(40.758, -73.9855)).toBe(false);
  });
});
