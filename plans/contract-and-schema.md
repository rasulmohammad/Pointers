# Task: shared contract, fakes and schema

Owner: Rasul. Status: approved by Rasul, Sat Dec 12.

## Goal

One set of types that the member app, the merchant console and the backend all use. Fake data that satisfies the types. A Postgres schema with the same fields.

## Files allowed

- `lib/contract.ts`
- `lib/fakes/*.ts`
- `lib/contract.test.ts`
- `db/schema.sql` (moved, see Progress)
- `netlify/database/migrations/0001_init.sql`


## Steps

1. Write record types from "Core records" in `docs/DESIGN.md`: Place, Partner, Card, Member, Visit, OfferRule, Offer, Special.
2. Add `simulated: boolean` to Member, Visit and Offer.
3. Write request and response types for `GET /places`, `POST /event`, `GET /suggestions`, `POST /rules`, `GET /results`.
4. Write fakes: 10 places, 3 partners, 3 cards, 5 members, a few visits, rules and offers.
5. Write `db/schema.sql` for Postgres with the same tables and columns (snake_case).
6. In `lib/contract.test.ts`, compare the columns in `schema.sql` with a field list exported from `contract.ts`. (Vitest only runs tests under `lib/`, `netlify/` and `src/`.)

## Decisions in this draft (review these)

- IDs are strings.
- Money is in US cents (integers). Points rates are numbers such as 1, 2, 3.
- `hours` on a place is a JSON object of day to open and close times, or null if unknown.
- `/suggestions` returns groups only: name, size, reason, offer, expected cost, expected return. It never returns a member ID.
- `/results` returns totals for each rule and day: sent, redeemed, spend, cost. It never returns a member ID.
- Partner rewards that are not confirmed carry `confirmed: false`, and the app shows "estimated".

## Done when

- `npm run check` passes.
- The schema test shows no difference between the contract and the schema.
- The schema applies with no error to a scratch Postgres database (after the database choice).

## Test on your end

Open `lib/contract.ts` and read the `/suggestions` and `/results` types.

## Progress

- Done: `lib/contract.ts`, `lib/fakes/index.ts`, `db/schema.sql`, `lib/contract.test.ts`.
- `npm run check` passes. A changed column name in `schema.sql` makes the test fail, as it should.
- Schema applied twice with no error to PGlite (in-memory Postgres). A negative daily limit is rejected.
- Fields added that the design doc does not list: `perk_value_cents` (partner), `offer_cost_cents` (offer_rule), `id` (visit, special), `source_url` (card). The value and net-return formulas need the first two.
- Sat Dec 12: Netlify Database applies files in `netlify/database/migrations/` on deploy. Moved `db/schema.sql` to `0001_init.sql`. Approved by Rasul.
