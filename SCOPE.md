# SCOPE
Last updated: Sat Dec 12, 2026 by Diana, from `docs/DESIGN.md`. Changes are agreed at standup.

Source of truth: `docs/DESIGN.md` ("Scope for the hackathon MVP"). If this file and the design doc disagree, the design doc is correct. Update this file to match.

## Must have (the demo fails without these)
- Member: live location with browser geolocation, started by a tap.
- Member: nearby list and map, ranked by total reward, re-sorted while walking.
- Member: in-app pop-up for a high-value place ahead.
- Member: place card with Bilt points, best card, perk, offer, open now and distance.
- Member: text-message nudges through Photon (opt-in).
- Member: demo mode that records and replays a walking route.
- Both: simulated members, visits and offers in the database, flagged as simulated.
- Merchant: customer-group suggestions with reason, expected cost and expected return.
- Merchant: offer rules that the merchant approves once and that deliver automatically within limits.
- Merchant: results view with offers sent, redeemed and estimated spend.

## Nice to have (only after must-haves are real, before freeze)
- Nightly String refresh of public partner and specials pages (String track).
- AI-written nudge messages and suggestion reasons through Netlify AI Gateway.
- Dollar value instead of points.
- Walk mode toggle and daily notification limit.
- Order ahead from the YES text, paid with Bilt Checkout staging (approved by Rasul, Dec 13). Plan: `plans/order-ahead.md`.

## Out of scope (do not build, even if easy)
- Uplift model trained on holdout data. Describe it as the production approach.
- Whop checkout for merchant boosts.
- Errand route planner and new-resident welcome walk.
- Real payments or real offers. (Real Bilt member data is in scope since Dec 12: Sign in with Bilt and the Account page.)
- Background location tracking (needs a native app).
- Trained machine learning models beyond simple scoring.
- Coverage outside Chelsea and the West Village.

## Deadlines (New York time)
- Sat 4 p.m.: foundations start (schema, data, deploy, Photon test).
- Sat 6 p.m.: shared schema merged. Live location shows on a phone.
- Sat 9 p.m.: core loop works. The walk is filmed while places are open.
- Sun 1 a.m.: feature freeze. No new features after this.
- Sun 2 a.m.: Devpost draft submitted.
- Sun 4 a.m.: no code after this.
- Sun 8 a.m.: Devpost deadline. Submit before this.
- Sun 10 a.m. to 12 p.m.: judging at the table.
