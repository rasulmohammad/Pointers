// Turns NYC Open Data restaurant inspection rows (dataset 43nn-pn8j) into Place records.
// The dataset has one row for each violation, so one restaurant has many rows.

import type { Place } from "./contract";

export const NYC_SOURCE = "nyc-open-data:43nn-pn8j";
export const AREA_ZIPS = ["10011", "10014"];

/** A box around Chelsea and the West Village. Used to catch bad coordinates. */
export const AREA_BOX = { minLat: 40.725, maxLat: 40.755, minLng: -74.015, maxLng: -73.985 };

/** The fields we read from one inspection row. Socrata sends every value as text. */
export interface InspectionRow {
  camis: string;
  dba?: string;
  building?: string;
  street?: string;
  zipcode?: string;
  cuisine_description?: string;
  inspection_date?: string;
  grade?: string;
  grade_date?: string;
  latitude?: string;
  longitude?: string;
}

const clean = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

export function inBox(lat: number, lng: number): boolean {
  const b = AREA_BOX;
  return lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng;
}

const sqlText = (s: string | null) => (s === null ? "null" : `'${s.replace(/'/g, "''")}'`);

/** SQL that inserts places. Safe to run twice: existing IDs are skipped. */
export function placesToSql(places: Place[]): string {
  if (places.length === 0) return "";
  const values = places.map(
    (p) =>
      `(${[sqlText(p.id), sqlText(p.name), sqlText(p.address), p.lat, p.lng, sqlText(p.cuisine), "null", sqlText(p.health_grade), sqlText(p.source)].join(", ")})`,
  );
  return (
    "insert into place (id, name, address, lat, lng, cuisine, hours, health_grade, source) values\n" +
    values.join(",\n") +
    "\non conflict (id) do nothing;\n"
  );
}

/** One Place for each restaurant. Newest row gives name and address. Newest graded row gives the grade. */
export function rowsToPlaces(rows: InspectionRow[]): Place[] {
  const byId = new Map<string, InspectionRow[]>();
  for (const r of rows) {
    if (!r.camis) continue;
    const list = byId.get(r.camis) ?? [];
    list.push(r);
    byId.set(r.camis, list);
  }

  const places: Place[] = [];
  for (const [camis, list] of byId) {
    list.sort((a, b) => (b.inspection_date ?? "").localeCompare(a.inspection_date ?? ""));
    const newest = list[0];
    const lat = Number(newest.latitude);
    const lng = Number(newest.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0 || lng === 0) continue;

    const graded = list
      .filter((r) => r.grade)
      .sort((a, b) =>
        (b.grade_date ?? b.inspection_date ?? "").localeCompare(a.grade_date ?? a.inspection_date ?? ""),
      )[0];

    places.push({
      id: `nyc-${camis}`,
      name: clean(newest.dba),
      address: `${clean(newest.building)} ${clean(newest.street)}, New York, NY ${clean(newest.zipcode)}`.trim(),
      lat,
      lng,
      cuisine: clean(newest.cuisine_description) || null,
      hours: null,
      health_grade: graded?.grade ?? null,
      source: NYC_SOURCE,
    });
  }
  return places.sort((a, b) => a.id.localeCompare(b.id));
}
