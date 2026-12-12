// Fetches NYC restaurant inspections for the walk area and writes data/places.json.
// Run: node scripts/import-nyc.ts   (Node 23 runs TypeScript directly. No key needed.)

import { mkdirSync, writeFileSync } from "node:fs";
import { AREA_ZIPS, inBox, rowsToPlaces, type InspectionRow } from "../lib/nyc-import.ts";

const FIELDS = [
  "camis", "dba", "building", "street", "zipcode", "cuisine_description",
  "inspection_date", "grade", "grade_date", "latitude", "longitude",
];

const params = new URLSearchParams({
  $select: FIELDS.join(","),
  $where: `zipcode in (${AREA_ZIPS.map((z) => `'${z}'`).join(",")})`,
  $limit: "50000",
});
const url = `https://data.cityofnewyork.us/resource/43nn-pn8j.json?${params}`;

const res = await fetch(url);
if (!res.ok) throw new Error(`NYC Open Data returned ${res.status}`);
const rows = (await res.json()) as InspectionRow[];

const places = rowsToPlaces(rows);
const outside = places.filter((p) => !inBox(p.lat, p.lng));
const duplicates = places.length - new Set(places.map((p) => p.id)).size;
const restaurants = new Set(rows.map((r) => r.camis)).size;

mkdirSync(new URL("../data/", import.meta.url), { recursive: true });
writeFileSync(new URL("../data/places.json", import.meta.url), JSON.stringify(places, null, 2) + "\n");

console.log(`rows fetched: ${rows.length}`);
console.log(`restaurants: ${restaurants}`);
console.log(`places written: ${places.length} (dropped ${restaurants - places.length} with no coordinates)`);
console.log(`outside area box: ${outside.length}`);
for (const p of outside) console.log(`  ${p.id} ${p.name} ${p.lat},${p.lng}`);
console.log(`duplicate ids: ${duplicates}`);
