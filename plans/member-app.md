# Member app

Owner: Diana. Status: tasks 1 to 6 built and on main (Sat Dec 12, about 7:45 p.m.). Next session: read "Handoff" first.
Source of truth: `docs/DESIGN.md`, sections "Recommendation and prediction logic", "Location design" and "Screens and user experience".

## Goal

A member opens the app on a phone and taps "Show rewards near me". The app shows nearby places on a map and in a list. The list is ranked by dollar value and re-sorts while the member walks. When a high-value place is ahead, the app shows a pop-up. A recorded walk replays through the same code path as live GPS.

## Files allowed

- `src/member/**`
- `src/lib/geo.ts`, `src/lib/ranking.ts`
- `src/lib/*.test.ts` (only `geo.test.ts` and `ranking.test.ts`)
- `plans/member-*.md`

All other files belong to other owners. If I need a change in one of them, I stop and write a file request.

## Read only (other owners)

- `lib/contract.ts` (Rasul): shared types. This is the source of truth for all shapes.
- `lib/fakes/index.ts` (Rasul): `fakePlacesResponse`, `fakeCards`, `fakeMembers`, `fakeRules`.
- `GET /api/places` (Rasul): serves fakes while `FAKE_PLACES` is not `false`.
- `POST /api/event` (Bek): not on main yet.
- `src/App.tsx` (Rasul): placeholder screen.
- `src/ui/**`, `src/styles/**`, `docs/brand.md` (Nikita): not on main yet.

## Dependencies

- Approved: `leaflet`, `react-leaflet`, `@turf/turf`, and `@types/leaflet` for types.
- `vitest` is already in the project.
- Installing them changes `package.json` and `package-lock.json`. Those files are Rasul's. I tell Rasul before I push.
- Guess: `react-leaflet` 4.x, because the project uses React 18. Version 5 needs React 19.

## State of main (Sat Dec 12, 6:15 p.m.)

- App setup, Netlify deploy and `npm run check` work. 50 tests pass.
- The contract and fakes are on main.
- `POST /api/event` and `src/ui` are not on main.

## Contract facts that change my brief

| My brief said | Contract on main says | What I do |
| --- | --- | --- |
| `GET /places?area=chelsea-wv&member=<id>` | `GET /api/places?area=chelsea-west-village`. No `member` parameter. | Use the contract path and area. |
| Place has `open_now` | Place has `hours` (null for NYC data) | Compute "open now" on the phone from `hours` in New York time. Null hours: show "Hours unknown" and treat as open. |
| Place has `offer` | No offer on a place. An offer comes back from `/event`. | The `offer` term in the value formula is 0 until an offer arrives. |
| Cards from `data/cards.json` | Cards come in `PlacesResponse.cards` | Use `PlacesResponse.cards`. |
| `perk` in dollars | `perk_value_cents` | Money is in cents everywhere. Show dollars on screen. |
| Event `{ type: "near", value_usd }` | `EventRequest { member_id, place_id, kind: "near_partner" \| "visited", value_cents }` | Use the contract. |
| Response `{ nudge }` | `EventResponse { nudged, reason, offer, message }` | Show the pop-up when `nudged` is true, with `message`. |
| Fakes with `VITE_FAKE_API` | Fakes are on the server (`FAKE_PLACES`) | Places: call the real function. Event: use a local fake in `src/member/fixtures.ts` until Bek merges `/api/event`. A new env variable needs approval, so I use a constant `USE_FAKE_EVENT` in `src/member/config.ts`. |
| Member from the server | No member endpoint | The setup screen lets the member pick linked cards from `PlacesResponse.cards`. Store the choice in `localStorage`. Demo member id: `m1`. |

## Requests to other owners

1. Rasul, `src/App.tsx`: render `<MemberApp />` from `src/member/MemberApp.tsx` at `/`. Reason: the member screen needs a route. (The placeholder text says Diana and Nikita replace it. I still ask first.)
2. Rasul, `package.json` and `package-lock.json`: add the approved map and geo packages. Reason: task 1 needs Leaflet.
3. Bek, `POST /api/event`: please match `EventRequest` and `EventResponse` in the contract. Until then I use a local fake.

## Design: one position stream

All positions go through one function, `onPosition(pos)`, in `src/member/location.ts`. Live GPS calls it. Replay calls it. Ranking, nudges, visits and recording all read from it. This makes a replay give the same result as the live walk.

```
watchPosition ─┐
               ├─> onPosition(pos) ─> record ─> geo (heading, speed) ─> rank ─> list + map
replay ────────┘                                                    └─> nudge check ─> POST /event
```

## Tasks

### 1. Live location (target Sat 6 p.m., highest risk)

Files: `src/member/location.ts`, `src/member/MapView.tsx`, `src/member/NearbyScreen.tsx`.

- A "Show rewards near me" button starts `navigator.geolocation.watchPosition` with `enableHighAccuracy: true`.
- The app never asks for location on page load. Safari ignores a prompt that a tap did not start.
- A Leaflet map with OpenStreetMap tiles shows a dot at the current position. The dot moves on each new position.
- The map shows the accuracy circle, so we can see GPS quality on the walk.

Done when:

- [ ] On an iPhone at the Netlify URL, the dot moves as I walk.
- [ ] On an Android at the Netlify URL, the dot moves as I walk.
- [ ] The page does not ask for location before the tap.

### 2. Geo and ranking logic

Files: `src/lib/geo.ts`, `src/lib/ranking.ts`, `src/lib/geo.test.ts`, `src/lib/ranking.test.ts`. Agent: `engineer`.

`geo.ts`:

- `walkingDistance(a, b)`: distance in metres (Turf).
- `walkingHeading(last3)`: bearing from the last 3 positions, not the compass. It returns `null` when the speed is below walking speed.
- `isAhead(heading, here, place)`: true when the place is within 45 degrees of the heading. When the heading is `null`, it is always false.
- `WALKING_SPEED_MPS`: a named constant. Assumption: 0.5 m/s.

`ranking.ts`:

```
value = s_hat * (r_bilt + r_card) * v_point + perk + offer
rank  = value * exp(-d / 300) * open * (1 + 0.5 * ahead)
```

- `r_card` is the best `earn_rates.dining` among the member's linked cards, from `PlacesResponse.cards`. A null rate counts as 0.
- Only partners get Bilt points. For a place with no partner, `r_bilt` is 0.
- All money is in cents.
- Named constants at the top of the file, each marked `// ASSUMPTION`:
  - `S_HAT_BY_CUISINE` (typical spend in dollars for each cuisine, with a default).
  - `V_POINT` (dollar value of one point).
  - `D0_METRES = 300`.
  - `NEARBY_RADIUS_METRES = 400`.
  - `NUDGE_THRESHOLD_CENTS`.

Done when:

- [ ] Vitest shows that a place ahead ranks above a place of the same value behind.
- [ ] Vitest shows that `isAhead` is false below walking speed.
- [ ] Vitest shows that a closed place has rank 0.
- [ ] Vitest checks one value by hand against the formula.

### 3. Nearby screen

Files: `src/member/NearbyScreen.tsx`, `src/member/PlaceList.tsx`, `src/member/usePlaces.ts`, `src/member/fixtures.ts`. Agent: `ui` for the screen, `engineer` for the data hook.

- Load places one time with `GET /api/places?area=chelsea-west-village`.
- Map on top, list below.
- Show places within about 400 m, ranked by dollar value.
- Re-sort on each new position, in less than 2 seconds.
- Hide closed places by default. A toggle shows them greyed out.
- Each row shows Bilt points, best card, perk, offer, open now and distance. Unconfirmed rewards show "estimated".

Done when:

- [ ] With fakes on, the list shows ranked places for a fixed position.
- [ ] On a new position, the list re-sorts in less than 2 seconds.
- [ ] The network tab shows no request with `lat` or `lng`.
- [ ] The closed-places toggle works.

### 4. Nudges and visits

Files: `src/member/nudges.ts`, `src/member/visits.ts`, `src/member/NudgeLayer.tsx`, `src/member/api.ts`, `src/member/config.ts`.

- When a place is ahead and its value passes `NUDGE_THRESHOLD_CENTS`, send `POST /api/event { member_id, place_id, kind: "near_partner", value_cents }`.
- Send it one time for each place in each walk.
- If the response has `nudged: true`, show `NudgePopup` with `message` with "Show me", "Not now" and "Don't ask here".
- "Don't ask here" stops nudges for that place (stored in `localStorage`).
- Visit: when the member stays within 25 m of a place for about 2 minutes, send `kind: "visited"` one time.

Done when:

- [ ] On a walk or a replay, the fake `/event` response shows the pop-up.
- [ ] The same place does not send "near" two times in one walk.
- [ ] A 2-minute stop near a place sends "visited". Walking past does not.

### 5. Demo mode: record and replay

Files: `src/member/recorder.ts`, `src/member/replay.ts`, `src/member/DemoControls.tsx`.

- Record each position with its timestamp to `localStorage`.
- An export button downloads the route as JSON.
- An import control loads a route JSON.
- Replay sends the recorded positions into `onPosition`, at 1x or 2x speed, with the original time gaps.

Done when:

- [ ] A replay gives the same ranking and the same pop-up as the live walk.
- [ ] An exported route imports on a second device and replays.

### 6. Edge states

Files: `src/member/LocationDenied.tsx`, `src/member/PickPlace.tsx`, `src/member/EmptyState.tsx`.

- Location denied: a search box for a neighborhood or address. Guess: a fixed list of Chelsea and West Village points is enough. A geocoding service needs a new dependency or key, so I will ask first.
- Accuracy worse than 30 m: "Are you at X or Y?" with the top 2 or 3 places.
- Nothing worth a stop: "Nothing worth stopping for right now. Enjoy the walk."
- Loading: a skeleton list, never a blank screen.

Done when:

- [ ] Each state shows when I force it (deny permission, fake accuracy of 50 m, empty fake list, slow fake).

### Stretch (only after tasks 1 to 6 are done, and before the Sun 1 a.m. freeze)

- Walk mode toggle.
- Daily nudge limit, default 3.
- Dollars or points toggle.

## Order and times

| Task | Target |
| --- | --- |
| 1. Live location | Sat 6 p.m. |
| 2. Geo and ranking | Sat 7 p.m. |
| 3. Nearby screen | Sat 8 p.m. |
| 4. Nudges | Sat 8:30 p.m. |
| 5. Demo mode | Sat 9 p.m. (record the filmed walk) |
| 6. Edge states | Sun 12 a.m. |

Test on a real iPhone and a real Android before Sat 9 p.m.

## Before each push

1. `git pull --rebase`
2. `npm run check`
3. Write "Test on your end" under "Progress" in this file.

## Open questions

- What are the values for `V_POINT` and `NUDGE_THRESHOLD_CENTS`? Guess: 1.5 cents for each point and 300 cents.
- For a place with null hours, is "treat as open, show Hours unknown" correct?
- Should the place list show the offer before a nudge? The contract has no offer on a place. A contract change would need a PR from Rasul.

## Handoff (Sat Dec 12, about 7:45 p.m.)

Start here in a new session.

### State

- Tasks 1 to 6 are on main. `npm run check` passes (199 tests at commit c5f73e4).
- iPhone walk tested (accuracy 13 to 21 m). Android: no device on the team. Not tested. Guess: it works, because the code uses only standard browser features.
- Rasul loaded 11 real partners (commit f9123d5): rates 1x to 4x, no perks, no hours. `/api/places` still serves fakes until `FAKE_PLACES=false`.
- `/api/event` (Bek) is not on main. The app falls back to `src/member/fixtures.ts` on a 404.
- `.claude/launch.json` is a local preview config. It is not committed.

### Open decisions for Diana (recommendation first)

1. Decided: 2 cents and $4 (see "Point value research" under Progress). Old note: keep 1.5 cents and $3. With a 4x dining card, 7 of 11 real partners pass $3 (St. Tropez $6.00, Cappone's $4.20, La Devozione $4.20, Le B $3.75, Stafili $3.60, Serafina $3.15, RH Guesthouse $3.00). At 2 cents, more pass. Without a card, only St. Tropez passes. Link the 4x demo card for the filmed walk. Ask Bilt staff for a point value.
2. List order. Recommend: keep the design formula. Sorting strictly by dollars removes most re-sorting while walking, because a place value does not change with position. Option: add a line "Sorted by value and how close it is" (about 5 minutes).
3. Unknown hours. Recommend: keep "count as open" and ask Rasul to add hours for the 11 partners. Counting them as closed hides every real place.

### Next steps

- Diana: film the walk before 9 p.m. (Demo mode: delete route, walk, export). Recheck map colors on the iPhone (close the tab, reopen).
- Done (Sat 8:10 p.m.): "New American" ($40) and "Greek" ($30) are in `S_HAT_CENTS_BY_CUISINE`. Guess: rough Manhattan averages. Stafili goes from $3.00 to $3.60. RH Guesthouse goes from $1.88 to $3.00 and now passes the nudge threshold.
- Code, after decisions: the list-order line, if approved.
- Stretch before the 1 a.m. freeze: daily nudge limit (default 3) first, then walk mode, then dollars or points.

### Requests to send

- Rasul: hours for the 11 partners. Set `FAKE_PLACES=false` when ready (tell the team first). Turn off the "Powered by Netlify" badge, which covers "Don't ask here" in the pop-up.
- Bek: ship `/api/event` with the contract shape. Confirm the demo member id (`m1` is a guess). Make sure the daily limit does not block the pop-up in a replay.

## Progress

### Sat Dec 12, task 1

- Done: `src/member/location.ts`. This is the one position stream: `onPosition`, `subscribe`, `startLiveLocation`. It has 4 tests, and they pass.
- Done: `useLiveLocation.ts`, `MapView.tsx`, `NearbyScreen.tsx`, `MemberApp.tsx`. GPS starts only from the button tap.
- Blocked: the map packages are not installed. Typecheck fails until they are. Nothing is pushed.
- Blocked: `src/App.tsx` does not render `MemberApp` yet.
- Not tested: browser, iPhone, Android.

### Sat Dec 12, 6:36 p.m., task 1 test

- PR #1 merged by Rasul. Live at https://pointerss.netlify.app.
- Mac (Wi-Fi location, no GPS): works. Accuracy about 35 m.
- iPhone, Safari, Meatpacking (Washington St and W 13th St): the prompt shows only after the tap. Accuracy 13 to 17 m. 20 updates in about 1 minute.
- Open: a one-block walk on the iPhone with the dot following. Then the same test on an Android.
- Task 2 (`src/lib/geo.ts`, `src/lib/ranking.ts`, 29 tests) pushed to main in 260d235.

### Sat Dec 12, task 3: Nearby screen

- Done: setup (Nikita's `Setup`), then map on top and ranked list below (Nikita's `PlaceCard`, `Toggle`, `PlaceListSkeleton`).
- Places load one time from `GET /api/places?area=chelsea-west-village`. No position goes to the server.
- The list re-ranks on each position. Measured: 6 to 17 ms for each re-sort in the browser.
- "Ahead" badge on places within 45 degrees of the walking direction.
- Closed places are hidden. The "Show closed places" toggle shows them greyed out at the end.
- Empty state: "Nothing worth stopping for right now. Enjoy the walk."
- Linked cards and opt-ins are stored on the phone. "Change linked cards" resets them.
- Local `vite` has no functions, so in dev only the app falls back to `lib/fakes`.
- Not tested: on a phone with the real deploy.

Test on your end: open https://pointerss.netlify.app on a phone. Pick a card, turn location on, tap "Show rewards near me". Walk. The list re-sorts and "Ahead" moves.

### Sat Dec 12, task 4: nudges and visits

- Done: `nudges.ts` (rules), `useNudges.ts` (hook), `NudgePopup` from Nikita wired into the Nearby screen. 12 tests.
- Nudge rule on the phone: a partner, ahead, open, value at or above $3, one time for each place in each walk, not "Don't ask here".
- `POST /api/event { member_id, place_id, kind: "near_partner", value_cents }`. No position in the body.
- If `nudged` is true, the pop-up shows the server `message`, or a line built from the rewards when `message` is null.
- "Show me" highlights and scrolls to the row. "Not now" closes. "Don't ask here" is stored on the phone.
- Visit: 2 minutes within 25 m of a partner sends `kind: "visited"` one time.
- `/api/event` is not on main (Bek). A 404 falls back to `src/member/fixtures.ts`. When Bek merges, the app uses the real function with no change.
- Browser test with a fake walk north to Ruby's: one near event, the pop-up, "Show me", one visited event after 2 minutes, "Don't ask here" holds after reload.
- Demo member id: `m1` (Guess).

Test on your end: open the app, walk toward a partner. The pop-up shows one time. Stay 2 minutes at the place. The network tab shows one "visited" event.

### Sat Dec 12, task 5: demo mode

- Done: `recorder.ts`, `replay.ts`, `DemoControls.tsx` (under "Demo mode" at the end of the Nearby screen).
- Every live position is saved with its timestamp in `localStorage` (up to 5,000 points). Replayed points are not saved again.
- Export downloads the route as JSON. Import reads a route file (another device works).
- Replay sends the points into `onPosition()` with the original timestamps and time gaps, at 1x or 2x. Replay stops live GPS first.
- A new walk (live start or replay) resets the position history and the "one nudge for each place" list. So a replay shows the same pop-up again.
- Vitest: a recorded walk, exported and imported, replays at 1x and 2x with the same ranking at each point, the same pop-up and the same visit.
- Browser: 7 live points recorded, then "Replay 2x": same list order at all 7 points, same pop-up, one near event.
- Limits: the route keeps adding points across walks until "Delete recorded route". Delete it before the filmed walk. "Don't ask here" also blocks the pop-up in a replay.

Test on your end: before the filmed walk, open "Demo mode" and delete the old route. Walk with location on. Export the route. Tap "Replay 2x". The same pop-up shows.

### Sat Dec 12, 7:01 p.m., iPhone walk (Meatpacking, Washington St)

- GPS: accuracy 14 to 21 m, 160 updates in about 3 minutes. The dot matched Google Maps (837 Washington St).
- Pop-up showed for Ruby's (fake). "Ahead" badges changed with the walking direction.
- Bug: on iOS Safari, pins and the dot showed in Leaflet's default bright blue. Class-based SVG colors did not apply. Fix: `MapView` passes token colors to Leaflet directly.
- The accuracy circle looks very large when the member zooms in. It now has a lighter fill.
- Request for Rasul (Netlify settings): the "Powered by Netlify" badge covers the "Don't ask here" button in the pop-up.

### Sat Dec 12, task 6: edge states

- Uses Nikita's `LocationFallback`, `WhichPlace`, `NothingNearby`, `LoadError` and `ReorderList` (rows glide when the order changes).
- Location off in setup, or denied: a search box with quick picks. The search runs on the phone against a fixed list of 9 spots (`spots.ts`) and the loaded place names. No geocoding service.
- A picked spot is a "manual" position: no walking direction, no nudge, not recorded. "Change place" and "Use my location instead" are shown.
- Location denied: the start button is hidden, because Safari does not ask again.
- Location unavailable: search box plus "Try location again".
- Live accuracy worse than 30 m: "Are you at X or Y?" with the 2 or 3 nearest open places within the accuracy radius. A pick highlights the place. It asks again only after accuracy was good once.
- Nothing open nearby: `NothingNearby`, with "Show closed places too" when closed places exist.
- Bug fixed during the test: "Use my location" after a manual spot, then a denial, left an empty screen.
- Browser test (375 px): location off, search miss ("Times Square"), search hit ("bleecker street"), quick pick, denied, low accuracy 120 m, pick, ask again.

Test on your end: in Safari settings, deny location for the site. Open the app. Search "Chelsea Market". The list shows.

### Sat Dec 12, 8:10 p.m., cuisine spend

- Added "New American" ($40) and "Greek" ($30) to `S_HAT_CENTS_BY_CUISINE`. `npm run check` passes (202 tests).
- Issue #3 (Nikita's file request) is done in task 6. It can be closed.

Test on your end: link the 4x demo card. Stand near Stafili Wine Cafe. Its value shows $3.60.

### Sat Dec 12, point value research

- Third-party sources value a Bilt point at about 2 cents (The Points Guy 2.2, Award Travel Finder 2.1, UpgradedPoints 2.0). Bilt publishes no official value.
- Bilt's help center says partner restaurants give 1x to 3x. A Bilt Mastercard promotion gives 10x in NY, NJ and CT.
- Rasul confirmed that the 1x to 10x partner rate limit is fine. The 4x rates stay.
- Decided by Diana: 2 cents for each point and a $4 nudge threshold. Both give a pop-up at the same 7 partners as 1.5 cents and $3.
- Done: `V_POINT_CENTS = 2`, `NUDGE_THRESHOLD_CENTS = 400`. Two hand-checked tests updated ($10.20 and $12.70). `npm run check` passes (202 tests).
- Browser (location off, Chelsea Market, 4x card): Ruby's Kitchen (fake) shows $10.20. No console errors.

Test on your end: pick the Demo Dining Card. Search "Chelsea Market". Ruby's Kitchen shows $10.20.

### File requests (send to Rasul, both done in PR #1)

1. File: `package.json`, `package-lock.json`.
   Change: `npm install leaflet@^1.9.4 react-leaflet@^4.2.1 @turf/turf@^7` and `npm install -D @types/leaflet`.
   Reason: task 1 map and task 2 distance math. Diana approved these packages. React 18 needs react-leaflet 4.
2. File: `src/App.tsx`.
   Change: replace the placeholder with `import { MemberApp } from "./member/MemberApp"; export default function App() { return <MemberApp />; }`.
   Reason: the member screen needs a route for the phone test at the Netlify URL. When the merchant console needs a route, add it beside this one.

### Test on your end (after both requests land)

1. Run `npm run dev`. Open the page. The page must not ask for location.
2. Tap "Show rewards near me". Allow location. A blue dot shows.
3. Open the Netlify URL on an iPhone and on an Android. Walk. The dot moves and the update count goes up.

### Sat Dec 12, about 9:50 p.m., optional taste profile (Bilt layer, step 2 start)

- `src/lib/ranking.ts` has an optional `MemberProfile` (`cuisineAffinity`, `spendCentsByCuisine`). It goes in `RankContext.profile`.
- Taste changes the order only: rank is multiplied by `1 + TASTE_BONUS * taste` (`TASTE_BONUS = 0.5`, ASSUMPTION). Dollar value and the nudge threshold do not change with taste.
- The member's own spend for a cuisine replaces the cuisine average in the value.
- Vitest proves that with no profile (undefined or null), `rankPlaces` gives the same output as before. 7 new tests. `npm run check` passes (306 tests).
- Not wired into the screen yet. The Bilt bridge fills the profile after the MCP inspection (`plans/member-bilt-mcp.md`, step 1).

Test on your end: run `npm run test -- src/lib/ranking.test.ts`. The "optional taste profile" tests pass.
