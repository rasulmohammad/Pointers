# Task: places and rules functions

Owner: Rasul. Status: approved by Rasul, Sat Dec 12.

## Goal

`GET /api/places?area` and `POST /api/rules`, as typed in `lib/contract.ts`. Both work with fakes first.

## Files allowed

- `netlify/functions/places.ts`
- `netlify/functions/rules.ts`
- `netlify/tests/places.test.ts`
- `netlify/tests/rules.test.ts`
- `lib/validate-rule.ts`
- `package.json`, `package-lock.json` (add `@netlify/database`, approved by Rasul)

## Steps

1. `places`: with `FAKE_PLACES=true`, return `fakePlacesResponse`. Never take a position as input.
2. `places`: unknown area gives 400 with an `ErrorResponse`.
3. `rules`: validate the body. Reject: unknown group or offer type, negative cost or limit, bad clock times, close before open.
4. `rules`: with fakes on, return the rule with a new ID, `status: "active"` and `created_at`. Do not save.
5. Tests for each rejected input and for the happy path.
6. Later, after Netlify DB is set up: read places and save rules in the database. Caching with Netlify Blobs comes last, only if the response is slow.

## Decisions in this draft (review these)

- Area name: `chelsea-west-village` is the only area.
- Hours that cross midnight (open 22:00, close 02:00) are rejected. `Guess:` no demo offer runs past midnight.
- The daily limit is applied by Bek's event function, because it sends the offers. The rules function only stores it. Confirm with Bek.

## Done when

- `npm run check` passes.
- `curl` on the deploy returns fake places, and a bad rule returns 400 with a reason.

## Test on your end

`curl https://<site>/api/places?area=chelsea-west-village`

## Progress

- Done with fakes: `GET /api/places` and `POST /api/rules`, with tests (18). `npm run check` and `npm run build` pass.
- Places uses fakes unless `FAKE_PLACES=false`. This way the deploy works with no new Netlify env variable.
- Rules validates and returns the rule but does not save it yet.
- Not done: database reads and writes (waits for Netlify DB), Blobs cache, confirm daily limit owner with Bek.
- Sat Dec 12: both functions use Netlify Database through `@netlify/database`. Tested with `netlify dev` on the local database: 1,030 places returned, a rule saved, an unknown merchant gives 400.
- `/api/places` still uses fakes in production until `FAKE_PLACES=false` is set in Netlify. The database has no partners or cards yet, so the app would show no rewards.
- `/api/rules` always saves to the database. A merchant ID must be a real place ID (for example `nyc-40355985`). Fake IDs like `p1` get 400.

