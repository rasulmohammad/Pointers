// Reads real Google Maps busy times for a few Chelsea restaurants with String's Google Maps add-on,
// and saves them to src/merchant/busy-snapshot.ts. Run once. The demo then reads the saved file, not the network.
// Needs STRING_API_KEY in .env (the add-on does not work without a key).
// Run: node --env-file=.env scripts/string-busy-times.ts ["Name, address" ...]
// Docs: https://docs.usestring.ai/sites/googlemaps

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BusyDay, BusyPlace, BusySnapshot } from "../src/merchant/busy-times.ts";

const BASE = "https://request.usestring.ai/v1/integrations/googlemaps";
const DEFAULT_QUERIES = [
  "Cookshop, 156 10th Ave, New York, NY 10011",
  "Txikito, 240 9th Ave, New York, NY 10001",
  "Los Tacos No. 1, 75 9th Ave, New York, NY 10011",
];
// Chelsea, to rank search results near our area.
const NEAR = { latitude: 40.7448, longitude: -74.0022 };

const key = process.env.STRING_API_KEY;
if (!key) {
  console.error("Set STRING_API_KEY in .env first. Make a key at https://portal.usestring.ai (API Keys).");
  process.exit(1);
}
const queries = process.argv.slice(2).length > 0 ? process.argv.slice(2) : DEFAULT_QUERIES;

type Json = Record<string, unknown>;

async function call(action: "search" | "place", body: Json): Promise<unknown> {
  const res = await fetch(`${BASE}/${action}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    const refusal = res.headers.get("x-string-refusal");
    throw new Error(`String ${action} failed: HTTP ${res.status}${refusal ? ` (${refusal})` : ""}: ${text.slice(0, 300)}`);
  }
  return JSON.parse(text) as unknown;
}

/** The rows in a String response. The docs show one row per item, so look for the first array of objects. */
function rows(value: unknown, depth = 0): Json[] {
  if (Array.isArray(value)) {
    if (value.every((v) => v && typeof v === "object" && !Array.isArray(v))) return value as Json[];
    return [];
  }
  if (value && typeof value === "object" && depth < 4) {
    for (const v of Object.values(value)) {
      const found = rows(v, depth + 1);
      if (found.length > 0 && found.some((r) => "placeId" in r || "name" in r)) return found;
    }
  }
  return [];
}

function toBusyPlace(row: Json): BusyPlace | null {
  const popular = Array.isArray(row.popularTimes) ? (row.popularTimes as Json[]) : [];
  const days: BusyDay[] = popular
    .map((d) => ({
      dayOfWeek: Number(d.dayOfWeek),
      hours: (Array.isArray(d.hours) ? (d.hours as Json[]) : []).map((h) => ({
        hour: Number(h.hour),
        typicalPct: Number(h.typicalPct ?? 0),
      })),
    }))
    .filter((d) => d.dayOfWeek >= 1 && d.dayOfWeek <= 7);
  if (typeof row.placeId !== "string" || typeof row.name !== "string") return null;
  const live = row.liveBusyness as Json | null | undefined;
  return {
    placeId: row.placeId,
    name: row.name,
    address: typeof row.address === "string" ? row.address : "",
    popularTimes: days,
    liveBusyness:
      live && typeof live.pct === "number"
        ? { pct: live.pct, text: String(live.text ?? ""), day: String(live.day ?? ""), hour: Number(live.hour) }
        : null,
  };
}

/** Does a plain fetch of the public Google Maps page show busy times? It did not on Dec 13. */
async function plainFetchHasBusyTimes(query: string): Promise<boolean | null> {
  try {
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
    const html = await (await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } })).text();
    return /% busy/i.test(html);
  } catch {
    return null;
  }
}

const places: BusyPlace[] = [];
for (const query of queries) {
  const found = rows(await call("search", { query, ...NEAR, limit: 1 }))[0];
  if (!found || typeof found.placeId !== "string") {
    console.warn(`No match for "${query}". Skipped.`);
    continue;
  }
  const detail = rows(await call("place", { items: [found.placeId], popularTimes: true }))[0];
  const place = detail ? toBusyPlace(detail) : null;
  if (!place || place.popularTimes.length === 0) {
    console.warn(`"${found.name}": Google has no busy times for it. Skipped.`);
    continue;
  }
  places.push(place);
  const live = place.liveBusyness ? `, live ${place.liveBusyness.pct}%` : ", no live reading";
  console.log(`OK  ${place.name}: ${place.popularTimes.length} days of busy times${live}.`);
}

const snapshot: BusySnapshot = {
  fetched_at: new Date().toISOString(),
  source: "Google Maps popular times, read with String (usestring.ai)",
  places,
  plain_fetch_found_busy_times: await plainFetchHasBusyTimes(queries[0]),
};

const out = fileURLToPath(new URL("../src/merchant/busy-snapshot.ts", import.meta.url));
writeFileSync(
  out,
  `// Saved busy times. scripts/string-busy-times.ts writes this file. Do not edit it by hand.
// Empty until the script runs: the console then uses the demo traffic.

import type { BusySnapshot } from "./busy-times";

export const busySnapshot: BusySnapshot = ${JSON.stringify(snapshot, null, 2)};
`,
);
console.log(`Saved ${places.length} places to src/merchant/busy-snapshot.ts.`);
console.log(`Plain fetch of the same page found busy times: ${String(snapshot.plain_fetch_found_busy_times)}.`);
if (places.length === 0) process.exitCode = 1;
