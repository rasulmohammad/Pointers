# Task: partner matcher

Owner: Rasul. Status: approved by Rasul, Sat Dec 12.

## Goal

Turn Rasul's partner list (CSV) into partner rows linked to places, with a review list for anything unsure. No partner reaches the database without Rasul's review.

## Files allowed

- `lib/partner-match.ts`
- `lib/partner-match.test.ts`
- `scripts/match-partners.ts`
- `data/partners.example.csv`
- `data/partners.csv` (Rasul's real list, later)
- `data/partner-review.md` (made by the script)
- `netlify/database/migrations/0003_widen_points_rate.sql` (approved by Rasul: 1x to 10x)
- `lib/contract.ts` (comment on the rate range only)
- `netlify/database/migrations/0004_partners.sql` (made by the script, only from the real list)

## CSV columns

`name, address, bilt_points_rate, perk, perk_value_cents, accepts_bilt_cash, confirmed, source_url, place_id`

Only `name` is required. `place_id` forces a match by hand. `confirmed` is `yes` or `no` (default `no`).

## Steps

1. Normalize names (case, accents, punctuation, "&", "the", "restaurant") and addresses ("W 10th St" equals "WEST 10 STREET").
2. Score each place: name likeness plus a bonus when house number and street are the same.
3. Sort every row into: matched, review (show top 3 candidates), or no match.
4. Rows with no `bilt_points_rate` go to review. The schema needs a rate from 1 to 10 (migration 0003). The script never invents one.
5. Write `data/partner-review.md`. With `--migration`, also write `0004_partners.sql` with only the matched rows that have a rate.
6. Tests with fixed sample places and partners.

## Decisions (review these)

- A match needs the same house number and street with name likeness 0.5 or more, or name likeness 0.9 or more with no second place close behind.
- Never commit a `0003` made from the example file. The example file has invented rates.

## Done when

- `npm run check` passes.
- `node scripts/match-partners.ts data/partners.example.csv` prints counts and writes the review file.

## Test on your end

Put your list in `data/partners.csv`. Run `node scripts/match-partners.ts data/partners.csv`. Read `data/partner-review.md`. Fix rows with a `place_id` column, then run again with `--migration`.

## Progress

- Sat Dec 12: done. 18 tests. `npm run check` passes (191 tests).
- On the example list with real NYC places: 3 matched, 2 review (three Joe Coffee shops, one row with no rate), 1 no match.
- `--migration` refuses any file named "example".
- Waiting for Rasul's real list in `data/partners.csv`.
- Sat Dec 12: Rasul's first 13 partners. Le Baratin dropped (same as Le B., Rasul's call). All marked confirmed (from the Bilt app, Rasul's call).
- Set by hand: St Tropez to nyc-50071506 (NYC data says 302 W 4th St, list says 304). La Devozione to nyc-50117118 (NYC data says 75 9th Ave, Chelsea Market).
- Móle has no rate, so it is not loaded.
- Migration 0003 widens the rate check to 1 to 10. Migrations 0001 to 0004 applied with no error to PGlite: 11 partners, 0 orphans.
