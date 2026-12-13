# Task: Nikita's file requests (issues #2 and #3)

Owner: Rasul does the work for both issues. Status: approved by Rasul, Sat Dec 12.
Source: GitHub issues #2 (to Rasul) and #3 (to Diana). Rasul took both.

## Goal

Put Nikita's merchant console on the deployed site. Wire her member-side states into the Nearby screen. Give the console real endpoints for suggestions and results.

## Files allowed

Issue #2 (Rasul's files):
- `src/App.tsx`
- `netlify.toml`
- `lib/contract.ts`
- `lib/fakes/index.ts`
- `netlify/functions/suggestions.ts` (new)
- `netlify/functions/results.ts` (new)
- `netlify/tests/suggestions.test.ts`, `netlify/tests/results.test.ts` (new)

Issue #3 (Diana's files, so this needs a PR and Diana's review):
- `src/member/NearbyScreen.tsx`
- `src/member/PlaceList.tsx`
- `src/member/nearby.ts`, `src/member/nearby.test.ts` (low-GPS rule)
- `src/member/location.ts` (add the `"manual"` position source)
- `src/member/searchPoints.ts`, `src/member/searchPoints.test.ts` (new)

## Steps

### Issue #2

1. `src/App.tsx`: render `MerchantConsole` when the path starts with `/merchant`. Otherwise render `MemberApp`.
2. `netlify.toml`: rewrite `/merchant` and `/merchant/*` to `/index.html` with status 200.
3. `lib/contract.ts`: add `HourTraffic { hour; expected_visits }` and `traffic: HourTraffic[]` in `SuggestionsResponse`. Add fake traffic to `lib/fakes`.
4. `GET /api/results?merchant=<id>`: read from the `offer` and `offer_rule` tables. One row for each rule and day. Cost is redeemed count times the rule's `offer_cost_cents`.
5. `GET /api/suggestions?merchant=<id>`: returns the fake response with the requested merchant ID. See "Decisions".

### Issue #3

1. `LocationFallback` when location status is `error`. Search uses a fixed list of Chelsea and West Village points, as `plans/member-app.md` says.
2. `ReorderList` in `PlaceList`.
3. `WhichPlace` when accuracy is worse than 30 m and 2 or more places are within 30 m.
4. `NothingNearby` and `LoadError` in place of plain text.

## Decisions in this draft (review these)

- Suggestions still return fakes. Real groups need simulated members and visits in the database. Bek owns that. `Guess:` the generator is not on main yet.
- Results are real database queries. They return no rows until simulated offers exist.
- No new env variable. Suggestions are always fake for now. Results always read the database.
- Search matches a fixed list of 6 points by name. Free-text addresses need a geocoding service, so they are not covered. Coordinates in the list are approximate.
- A searched point is a position with source `"manual"`. The route recorder ignores it, because it only records `"live"` points.
- Low GPS: 2 or more places within 30 m. `WhichPlace` shows the 3 closest. Issue #3 says "2 or 3".

## Done when

- `npm run check` passes.
- `/merchant` shows the console. A reload on `/merchant` does not return 404.
- `GET /api/results` and `GET /api/suggestions` return the contract shapes.

## Test on your end

- `npm run dev`, then open `/merchant`. The console loads.
- Deny location in the browser. The search box shows. Tap "Chelsea Market". The list shows places near it.
- Replay a route. The list rows glide when the order changes.
- `netlify dev`, then `curl "localhost:8888/api/results?merchant=nyc-40355985"`.

## Progress

- Sat Dec 12: all steps for issues #2 and #3 are done on branch `nikita-file-requests`. Not committed or pushed yet.
- `npm run check` and `npm run build` pass (192 tests).
- Tested with `netlify dev`: `/merchant` returns 200. `/api/suggestions` returns the contract shape. `/api/results` returned the right row from two test offers in the local database (sent 2, redeemed 1, spend 3900, cost 250). The test rows are deleted.
- Not tested in a browser: the location fallback, the "Are you at...?" question and the row glide. They have unit tests for the logic only.
- Open: PR needed (contract and Diana's files). Diana must review. Bek must confirm that suggestions stay fake until the simulated data exists.
- Sat Dec 12, later: main moved on. Bek's suggestions and results functions and Diana's edge states replace this branch's versions. Only the `/merchant` route, the `netlify.toml` rewrite and the plan files moved to main.
- The `HourTraffic` contract change is skipped. The console on main reads traffic from `src/merchant/data.ts` and `src/merchant/traffic.ts`. It does not call `/api/suggestions` for traffic.
