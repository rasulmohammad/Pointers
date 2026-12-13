// Matches a partner CSV to the places in data/places.json.
// Run: node scripts/match-partners.ts data/partners.csv [--migration]
// Writes data/partner-review.md. With --migration, also writes
// netlify/database/migrations/0003_partners.sql from matched rows only.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Place } from "../lib/contract.ts";
import { matchAll, parseCsv, partnersToSql, reviewMarkdown, type PartnerRow } from "../lib/partner-match.ts";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
if (!file) {
  console.error("usage: node scripts/match-partners.ts <partners.csv> [--migration]");
  process.exit(1);
}
if (args.includes("--migration") && file.includes("example")) {
  console.error("refusing: the example file has invented rates. Use your real list.");
  process.exit(1);
}

const places = JSON.parse(readFileSync(new URL("../data/places.json", import.meta.url), "utf8")) as Place[];
const rows = parseCsv(readFileSync(resolve(file), "utf8")).filter((r) => r.name) as unknown as PartnerRow[];
const results = matchAll(rows, places);

writeFileSync(new URL("../data/partner-review.md", import.meta.url), reviewMarkdown(results));

const count = (s: string) => results.filter((r) => r.status === s).length;
console.log(`rows: ${rows.length}`);
console.log(`matched: ${count("matched")}, review: ${count("review")}, no match: ${count("no_match")}`);
console.log("wrote data/partner-review.md");

if (args.includes("--migration")) {
  const partners = results.flatMap((r) => (r.partner ? [r.partner] : []));
  const header =
    `-- ${partners.length} partners from ${file}, matched by scripts/match-partners.ts.\n` +
    "-- Rows with confirmed = false show as estimated in the app. Do not edit by hand.\n\n";
  writeFileSync(new URL("../netlify/database/migrations/0003_partners.sql", import.meta.url), header + partnersToSql(partners));
  console.log(`wrote netlify/database/migrations/0003_partners.sql (${partners.length} partners)`);
}
