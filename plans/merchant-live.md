# Merchant live dashboard and role choice at sign-in

Owner: Diana. Approved by: Diana (Sat Dec 12, in chat). Rasul does the Bilt data layer.

## Goal

A merchant can pick "I run a restaurant" on the first screen and open the merchant console.
The console opens on a new Live tab: sales right now, inventory, and an agent.
The agent watches traffic and inventory. When the hour is slow and stock is high, it proposes a reward boost.
The merchant approves the boost with one tap. The boost becomes an offer rule (POST /rules).

## Out of scope for this task

- Real merchant accounts or auth. Merchant sign-in is a demo sign-in, stored in the browser.
- Real POS or inventory data. All sales and stock are mock data, flagged simulated.
- AI Gateway wording for agent alerts. The agent is rules-based now. AI wording is a nice-to-have.
- Contract or schema changes.

## Files allowed

- `src/ui/Landing.tsx`, `src/ui/landing.css`, `src/ui/Landing.test.tsx` (role choice; optional props, no break)
- `src/member/MemberApp.tsx` (pass the merchant handler to Landing only)
- `src/App.tsx`, `src/nav.ts` (switch between the member and merchant apps without a reload)
- `src/merchant/*` (new: `LiveScreen.tsx`, `MerchantApp.tsx`, `agent.ts`, `agent.test.ts`, `live-data.ts`, `session.ts`)
- `plans/merchant-live.md`

## Done when

- Landing shows "Member" and "Merchant" choices. Merchant goes to `/merchant`.
- `/merchant` without a merchant session shows the merchant sign-in.
- Live tab shows sales so far today, open tables, average check, a sales feed, and inventory with stock levels.
- The agent shows at least two alerts with reason, cost and expected return. Approve saves a rule. Dismiss hides it.
- A "Simulate time" control moves the clock so the demo can show a slow hour.
- No member name, address, phone or location on any merchant screen (privacy test covers the new data).
- `npm run check` passes.

## Autopilot (added Dec 13)

The agent acts by itself inside limits the merchant sets once: daily budget, most points, hours, and free items from stock that spoils.
Each hour it starts a boost at the lowest step, raises it while visits stay low, and stops when visits recover, the hours end or the budget runs out.
Each start or raise sends a simulated text to members nearby (a group count, no names) and to the owner. The owner can reply UNDO.
It writes an activity log and a lesson: the step to start at next time. Files: `autopilot.ts`, `autopilot.test.ts`, `AutopilotPanel.tsx`.
Texts are on screen only. Nothing goes through Photon.

## Test on your end

1. Run `npm run dev:bilt` or `netlify dev --port 45454`. Open http://localhost:45454.
2. Pick Merchant, then Continue. The Live tab opens.
3. Move the time slider to 3 p.m. Approve the agent's boost. Open Today and see the new active offer.
4. Press "Play the afternoon". Watch the autopilot start, raise and stop a boost, and the texts it sends.

## Real busy times with String (added Dec 13)

Approved by Diana, after the feature freeze.

- `scripts/string-busy-times.ts` runs once. It calls String's Google Maps add-on (`search`, then `place` with `popularTimes: true`) and saves `src/merchant/busy-snapshot.ts`.
- The console reads the saved file. It makes no network call at run time.
- Real: restaurant name, address, usual busyness for each hour. Simulated: sales, stock, members, texts.
- No snapshot, or too little data for the day: the console uses the Ruby's Kitchen demo.
- A plain fetch of the same Google Maps page shows no busy times. String returns them.
- The slow-hour line is now 60% of the busiest hour, not 50%.
- New files: `scripts/string-busy-times.ts`, `src/merchant/busy-times.ts`, `busy-snapshot.ts`, `busy-times.test.ts`, `busy-real.stress.test.ts`.
- To refresh: put `STRING_API_KEY` in `.env`, then run `node --env-file=.env scripts/string-busy-times.ts`.
