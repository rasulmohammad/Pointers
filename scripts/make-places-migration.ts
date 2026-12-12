// Writes netlify/database/migrations/0002_seed_places.sql from data/places.json.
// Run once: node scripts/make-places-migration.ts
// Never re-run after the migration is applied on a deploy. For new data, write a new migration.

import { readFileSync, writeFileSync } from "node:fs";
import type { Place } from "../lib/contract.ts";
import { placesToSql } from "../lib/nyc-import.ts";

const places = JSON.parse(readFileSync(new URL("../data/places.json", import.meta.url), "utf8")) as Place[];
const header = `-- ${places.length} places from NYC Open Data (43nn-pn8j), ZIP 10011 and 10014.\n-- Made by scripts/make-places-migration.ts. Do not edit by hand.\n\n`;
writeFileSync(
  new URL("../netlify/database/migrations/0002_seed_places.sql", import.meta.url),
  header + placesToSql(places),
);
console.log(`wrote ${places.length} places`);
