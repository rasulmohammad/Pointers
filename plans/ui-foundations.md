# UI foundations

Owner: Nikita (UI). Status: approved by Nikita on Sat Dec 12, 2026, with color Option A.

## Goal

Give the member app and the merchant console one visual system, shared components and the merchant screens. Every screen must be readable outdoors and usable with one hand while walking.

## Files allowed

- `docs/brand.md`
- `src/styles/**`
- `src/ui/**`
- `src/merchant/**`
- `plans/ui-*.md`

All other files need a file request (see "File requests" below).

## Data

`lib/contract.ts` and `lib/fakes` are not on main yet. Until they arrive, temporary fake data goes in `src/ui/fixtures.ts`. The types use the agreed shapes:

- Place: `{ id, name, lat, lng, cuisine, open_now, distance_m, partner: { bilt_points_rate, perk, confirmed }, offer?: { id, text, value_usd }, value_usd, simulated }`
- Suggestion: `{ group, size, reason, offer: { type, value }, expected_cost, expected_return }`
- Rule: `{ merchant_id, target_group, offer_type, offer_value, hours, daily_limit }`
- Results: `{ sent, redeemed, spend, cost }`
- Card (for setup): `{ id, name }`, from the `card` record in `docs/DESIGN.md`.

When `lib/contract.ts` arrives, import its types and delete the copies in `fixtures.ts`.

## Tasks

### 1. Brand and tokens

Write `docs/brand.md` and `src/styles/tokens.css`. Proposed answers to the `ui` agent brand questions are below. Change any of them before you approve.

| Question | Proposed answer |
| --- | --- |
| User and place | Member: walking outdoors, phone in one hand, bright light. Merchant: desktop, a 2-minute check between rushes. |
| Feel (3 words) | Clear, calm, trusted |
| Main color | Option A (chosen): near-black `#111111` with a green accent `#0B7A4B` for money value. |
| Mode | Light mode only. Light mode is easier to read in sunlight. Dark mode is out of scope this weekend. |
| Font | System font stack. No download. |
| Reference | Apple Maps place sheets and Citymapper lists, for layout only. |

Rules for the tokens:

- Colors: background, surface, text, muted text, border, primary, primary text, success, warning, error, and value (money).
- Text and important icons have a contrast ratio of 7:1 or more (WCAG AAA). Muted text has 4.5:1 or more.
- 5 font sizes. Body text is 17 px or more on the member side.
- Spacing scale: 4, 8, 12, 16, 24, 32, 48 px.
- Radius: small, medium, large.
- Tap target: 48 px minimum (`--tap-min: 48px`).

Done when:

- [ ] `src/styles/tokens.css` loads in the page and the variables show in browser dev tools.
- [ ] `docs/brand.md` lists every token in `tokens.css`, with its value and use.
- [ ] Each text color pair passes the contrast rule above.

### 2. Shared components (`src/ui`)

Button, Card, Badge ("Estimated", "Simulated"), PlaceCard, NudgePopup (Show me, Not now, Don't ask here), Toggle, Skeleton.

- Presentational only: props in, callbacks out. No data fetching. No global state.
- Each component uses tokens only. No one-off colors or spacing.
- Each interactive element is 48 px or larger and works with a keyboard.
- PlaceCard shows Bilt points rate, perk, offer, open now, distance and estimated dollar value. It shows the "Estimated" badge when `partner.confirmed` is false. It shows the "Simulated" badge when `simulated` is true. It shows "Offer used up" instead of hiding a used offer.

Done when:

- [ ] A gallery page shows each component with fake data from `fixtures.ts`.
- [ ] The gallery looks correct at 390 px wide and at desktop width.
- [ ] `npm run check` passes.

The gallery page is `src/ui/gallery.html`. In `npm run dev` it opens at `/src/ui/gallery.html`, so no other file must change. A `/ui` route needs a file request (see below).

### 3. Setup screen (`src/ui/Setup.tsx`)

- Pick linked cards by name from a list. Never ask for or show card numbers.
- Three separate opt-in toggles: location, personalized offers, text messages. All are off at the start.
- Phone number field. It shows only when the text messages toggle is on. It is optional.
- The "Show rewards near me" button calls `onStart`. The parent starts geolocation from that tap, because Safari ignores prompts not tied to a tap.
- Output: `onStart({ cardIds, optIns: { location, offers, texts }, phone? })`.

Done when:

- [ ] The setup screen is in the gallery and works at 390 px wide.
- [ ] A new user can complete it in under 60 seconds.

### 4. Merchant console (`src/merchant`)

Four screens with fake data first: Today, Suggestions, Offer rule, Results.

- Today: traffic by hour as a simple bar chart in CSS. Slow hours are marked. Active offers are listed.
- Suggestions: one card for each group with group, size, reason, offer, expected cost and expected return. Buttons: Approve, Edit, Skip. Approve and Edit open the Offer rule form.
- Offer rule: group, offer type, offer value, hours, daily limit. Save calls an `onSave(rule)` prop. The parent sends `POST /rules`. Until the function exists, the parent logs the rule.
- Results: offers sent, redeemed, estimated spend, cost. Filter by rule and day.
- Privacy: no screen shows a member name, address, phone or location. Types for merchant screens have no personal fields. A test checks that the fixtures for merchant screens contain no personal fields.

Done when:

- [ ] All four screens show in a merchant page with fake data.
- [ ] Approve, then Save, produces a valid Rule object.
- [ ] The privacy test passes in `npm run check`.
- [ ] The screens look correct at desktop width and at 390 px wide.

### 5. Polish for the Vert (best UI and UX) track

- Smooth list re-ordering with CSS only. Guess: the View Transitions API with a CSS fallback is enough. No animation library.
- Skeleton loading. Never a blank screen.
- Empty and error states from `docs/DESIGN.md`: nothing nearby, location denied (search box), low GPS confidence ("Are you at X or Y?"), closed places greyed out with a toggle, offer used up.
- Respect `prefers-reduced-motion`.

Done when:

- [ ] Each state shows in the gallery.
- [ ] Re-ordering is smooth on an iPhone and an Android phone.

## File requests (for Rasul)

These files are not in my list. I will not edit them.

1. Done: `src/member/MemberApp.tsx` and `src/merchant/MerchantConsole.tsx` import `tokens.css`.
2. `src/App.tsx`: render `<MerchantConsole />` from `src/merchant/MerchantConsole.tsx` when `location.pathname` starts with `/merchant`. No router dependency. Reason: the merchant console must be on the deployed site for the demo.
3. Done: `lib/contract.ts` has a `Card` type.
4. `lib/contract.ts`: add an hourly forecast for the Today screen, for example `HourTraffic { hour, expected_visits }` in the suggestions response. Reason: the Today screen uses local fake data until then (`src/merchant/traffic.ts`).
5. Backend: `GET /api/suggestions` and `GET /api/results`. Reason: the Suggestions and Results screens use `src/merchant/data.ts` until then.

## File requests (for Diana, member app)

These files are not in my list. I will not edit them.

6. `src/member/PlaceList.tsx`: render the rows with `ReorderList` from `src/ui/ReorderList.tsx` (`items={rows}`, `getKey={(r) => r.place.id}`). Reason: rows glide to their new place when the ranking changes. It uses no new dependency.
7. `src/member/NearbyScreen.tsx`: when location `status` is `"error"`, show `LocationFallback` from `src/ui/states.tsx` with the search box. Use `reason="denied"` for a permission error, else `"unavailable"`. Reason: DESIGN.md says the app must still work when location is denied.
8. `src/member/NearbyScreen.tsx`: when `position.accuracy` is worse than 30 m and 2 or 3 places are within about 30 m, show `WhichPlace`. Reason: DESIGN.md, "Low GPS confidence".
9. Optional: use `NothingNearby` and `LoadError` from `src/ui/states.tsx` in place of the plain text, so all states look the same.

10. Done in PR (`ui/map-vector`): a plain map in the UI's colors. OpenFreeMap vector tiles, drawn by MapLibre 5 through `@maplibre/maplibre-gl-leaflet` (approved by Nikita, Dec 12). Style: `src/ui/mapStyle.ts`. Layer: `src/ui/VectorBaseMap.tsx`. It replaces the grey filter from `ui/map-mono`. CARTO was rejected: it needs an API key.
11. `src/member/member.css` and `NearbyScreen.tsx`: show the list as a white bottom sheet over the map (top radius `--radius-lg`, `--shadow-sheet`, a grey handle), with one screen title. Reason: the new look (see `docs/brand.md`, "Look").

12. `src/member/MapView.tsx`: show the member's position with `LocationMark` from `src/ui/LocationMark.tsx` (a Leaflet `divIcon`), in place of the blue `CircleMarker`. Keep the accuracy `Circle`, in a neutral color. Reason: Nikita's request. The brand mark shows "you are here".

## Dependencies

None. If a task needs a dependency (for example a test library for components), I stop and ask Nikita first.

## Test on your end

- Run `npm install`, then `npm run dev`.
- Open `/src/ui/gallery.html` at 390 px wide and at desktop width.
- Open `/src/merchant/index.html?fake`. Go to Suggestions, tap Approve, enter a cost and save. The rule shows on Today.
- Run `npm run check`.

## Progress

- Task 1: `docs/brand.md`, `src/styles/tokens.css` and `src/styles/contrast.test.ts` are committed. All tokens are listed in `docs/brand.md`. Contrast was checked with a script. `npm run check` did not run, because Node is not installed on this machine. Not pushed.
- Task 1 is pushed. `npm run check` passes.
- Task 2: components are in `src/ui/components.tsx` and `src/ui/ui.css`. The gallery is `src/ui/gallery.html`. It was checked in the browser at 390 px and at desktop width. All buttons are 48 px or larger. The console shows no errors.
- `PlaceCard` takes a `PlaceCardData` view model with computed values (open now, distance, value in cents). The contract has no such fields, because the phone computes them. The member app owner maps `PlaceWithRewards` to `PlaceCardData`.
- Task 3: `src/ui/Setup.tsx`, `src/ui/setup.css` and `src/ui/setup-logic.ts` (with tests). It is in the gallery. Checked at 390 px: card pick, 3 toggles off at the start, phone field only with texts on, errors for an empty or bad phone, and `onStart` output. With location off, the button says "Show rewards" and the parent shows the search box.
- Task 4: the merchant console is in `src/merchant`. Open `/src/merchant/index.html?fake` in `npm run dev`. Without `?fake`, Save calls `POST /api/rules`. Checked at desktop width and 390 px: forecast with slow hours, suggestions, Approve and Edit forms, field errors with focus, Save, active offers, results with filters. All fields are 48 px. `privacy.test.ts` checks that merchant data has no personal fields or member IDs.
- Task 5: `src/ui/ReorderList.tsx` animates list order with View Transitions (CSS motion, 250 ms, off with reduced motion, instant fallback without support). `src/ui/states.tsx` has `NothingNearby`, `LoadError`, `LocationFallback` and `WhichPlace`. All are in the gallery. Checked at 390 px: the transition runs with one group for each row, every button works, no control is under 48 px. Wiring into the member screen needs Diana (file requests 6 to 9).
- Not checked: smooth re-ordering on a real iPhone and Android phone. Guess: iOS Safari 18 and Chrome on Android support View Transitions. Older browsers update the list without motion.
- Restyle (Dec 12, Nikita's request): new look close to the Bilt member app. Bronze accent and value, pill buttons, large borderless cards with soft shadow, neutral trust badges, "No rewards" in place of "$0 back". Map pins turn bronze on their own (MapView reads the tokens). Checked: member app at 390 px with a fake position, gallery, merchant console at desktop width.
- Location mark: `src/ui/LocationMark.tsx` draws the Bilt brick mark on a black badge with a pulse, plus a neutral `dot` fallback. In the gallery. Checked at 390 px. Not checked on a real Leaflet map, because `MapView` is Diana's file (request 12).
- Known gotcha: CARTO basemaps need an API key now (tiles show "API KEY REQUIRED").
- Known gotcha: MapLibre 6 loads its worker from a separate file, and Vite's pre-bundling breaks it ("Worker failed to load"). Use MapLibre 5. After a MapLibre version change, delete `node_modules/.vite` and restart the dev server.
- `tokens.css` now sets `box-sizing: border-box` for all elements. Without it, inputs with padding were 68 px tall.
- Change from the approved plan: `#0b7a4b` has 5.4:1 contrast on white, so it is used for fills only. Money text uses `--color-value` `#075c38` (8.1:1).
