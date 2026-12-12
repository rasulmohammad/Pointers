# Task: NYC restaurant import

Owner: Rasul. Status: approved by Rasul, Sat Dec 12.

## Goal

A clean list of restaurants in the walk area, as JSON, from NYC Open Data dataset `43nn-pn8j`. No key is needed.

## Files allowed

- `lib/nyc-import.ts` (clean-up logic)
- `lib/nyc-import.test.ts` (Vitest only runs tests under `lib/`, `netlify/` and `src/`)
- `scripts/import-nyc.ts` (fetch and write)
- `data/places.json`
- `scripts/make-places-migration.ts`
- `netlify/database/migrations/0002_seed_places.sql`

## Steps

1. Fetch rows for the chosen ZIP codes from the Socrata API.
2. Keep one row for each restaurant (field `camis`). Keep the newest grade.
3. Drop rows with no coordinates or with coordinates at 0.
4. Map each row to the Place type fields: id, name, address, lat, lng, cuisine, health grade, source.
5. Write `data/places.json`.
6. Test the clean-up step with fixed sample rows: one row for each ID, newest grade kept, bad points dropped.

Run locally with `node scripts/import-nyc.ts` (Node 23 runs TypeScript directly). No new dependency.

## Decisions in this draft (review these)

- Area: ZIP 10011 (Chelsea) and 10014 (West Village). Approved by Rasul.
- Hours are null. The dataset has no opening hours.
- Loading into the database waits until the schema exists.

## Done when

- `npm run check` passes.
- The script prints the row count, the count of points outside the area box, and the count of duplicate IDs (both 0).

## Test on your end

Run `node scripts/import-nyc.ts` (it rewrites the file from live data). Open `data/places.json` and check a few places you know.

## Progress

- Done. 8,352 rows fetched, 1,056 restaurants, 1,030 written (26 had no coordinates).
- 0 points outside the area box. 0 duplicate IDs. `npm run check` passes.
- Grades: A 706, B 47, C 9, N 79, Z 26, none 163.
- Note: the list has places the public cannot enter, for example "GOOGLE CHELSEA MARKET" (an office cafeteria). Partner matching ignores them, so this is not a problem for the demo.
- Sat Dec 12: load places with a migration made from `data/places.json`, because the CLI cannot run SQL on production. Approved by Rasul.
- Places load through `0002_seed_places.sql` on the next deploy. Tested on the local database: 1,030 rows.
