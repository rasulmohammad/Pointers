// Writes netlify/database/migrations/0005_seed_simulated.sql: 200 simulated members and 6 months of visits.
// Run once: node scripts/make-simulated-migration.ts
// Never re-run after the migration is applied on a deploy. For new data, write a new migration.

import { readFileSync, writeFileSync } from "node:fs";
import type { Place } from "../lib/contract.ts";
import { generateWorld, worldToSql } from "../lib/brain/simulate.ts";

const places = JSON.parse(readFileSync(new URL("../data/places.json", import.meta.url), "utf8")) as Place[];
const world = generateWorld(places);
const header =
  `-- ${world.members.length} simulated members and ${world.visits.length} simulated visits. Every row has simulated = true.\n` +
  `-- Made by scripts/make-simulated-migration.ts. Do not edit by hand.\n` +
  `-- Demo anchor places: ${world.anchorIds.join(", ")}\n\n`;
writeFileSync(new URL("../netlify/database/migrations/0005_seed_simulated.sql", import.meta.url), header + worldToSql(world));
console.log(`wrote ${world.members.length} members, ${world.visits.length} visits, anchors ${world.anchorIds.join(", ")}`);
