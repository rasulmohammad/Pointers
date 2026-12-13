# Member app: Bilt layer (Bilt member MCP)

Owner: Diana. Status: step 1 (connect and inspect) is ready to run. Steps 2 and later are not approved yet.
Source: Diana's handoff "Adding the Bilt layer to what we've built" (Sat Dec 12, evening), the Bilt track guide PDF, and https://mcp.bilt.com/docs.
Related: Rasul owns the landing page and app sign-in. This task does not build app sign-in.

## Why

The Bilt track asks for a working slice of a new Bilt product that uses the live Bilt member MCP (and Bilt Checkout). Judges score: a real member problem, how much works end to end, and whether Bilt would build it. Bonus: what is missing from the MCP or Checkout.

We pitch the app as an extension of Bilt Neighborhood OS, close to Bilt's "Dining and experiences" idea starter.

## Golden path (one flow, all real)

1. The member taps "Connect Bilt" and signs in with their Bilt account.
2. The app reads points, status tier and Bilt Card transactions. It builds a taste profile: cuisines, typical spend, usual times.
3. While the member walks, the app searches nearby restaurants with live availability. It ranks them with the profile and our partner rewards.
4. Nudge: "Italian like you love, table at 7:30, about $4 back."
5. The member taps Book and confirms. MCP `make_reservation` books it.
6. The member prepays an offer through Bilt Checkout (staging, no real money).
7. Confirmation: booked, paid, points and tier progress.

Only the partner points rates do not come from Bilt. The MCP has no partner data.

## Facts (checked Sat 8:50 p.m.)

- Server `https://mcp.bilt.com/mcp`. Without a token it returns 401.
- Sign-in: OAuth 2.1 with PKCE at `https://www.bilt.com/realms/BILT`. Phone number and one-time code, then a consent screen.
- Client id `hackathon-connector`. Return address must be exactly `http://localhost:45454/callback` or `http://127.0.0.1:45454/callback`. A return to `https://pointerss.netlify.app/...` is refused (tested, 400).
- One scope only: `member:account:manage`.
- No tool takes a member id. Each call sees only the signed-in member.
- Six action tools: `make_reservation`, `cancel_dining_reservation`, `book_fitness_class`, `cancel_fitness_classes_booking`, `freeze_bilt_card`, `unfreeze_bilt_card`. All other tools only read.
- Limits: 60 tool calls each minute. Access tokens last 15 minutes, refresh tokens up to 5 days. Access ends the Monday after the event.
- Errors: `isError: true` with a code such as `[RATE_LIMITED]`. A decline is `success: false` with `error_code`. `[ACCESS_NOT_ENABLED]` means a reconnect does not help.
- Checkout: staging, guest only, one merchant. Client id `partner-bilt-hackathon`. The secret is only in the track guide PDF. Keep it server-side. Never put it in code, the repo, chat or screenshots.

## Step 1: connect and inspect (tonight)

Setup (done Sat 9 p.m.): the `bilt` connector is added to Claude Code for this project only (local scope). Status: connected, 71 tools.

Diana signs in: run `claude` in a terminal in the repo, then `/mcp`, select `bilt`, and sign in.

Then, in a new session, read-only:

1. List every tool with its inputs.
2. Points balance, tier and progress to the next tier.
3. Last 20 Bilt Card transactions, raw output.
4. Last month's spend summary, raw output.
5. Earning history for 3 months. Does it show Neighborhood dining from other linked cards?
6. Restaurant search near Chelsea Market for 2 tonight. Exact input and raw output. No booking.
   - Try Omnisearch with "Italian near Chelsea Market".
   - Try "Get restaurant by name" with 3 of our partners (St. Tropez, Cappone's, La Devozione). Does it return an id, address or location?
   - Try "Get reservation availability" for one result, for 2 people tonight.
7. `get_offers`, raw output.
8. Bilt Checkout quick start: which merchant is it pinned to?

Rules for step 1:

- Call no action tool. If a tool asks to book, cancel, freeze or unfreeze, deny it.
- Save raw outputs to `samples/bilt/<step>-<tool>.json`. `samples/` is ignored by git through `.git/info/exclude` on Diana's laptop only. They contain real personal data. Never commit them, paste them into chat or put them in a screenshot.
- Write the tool names and input shapes (not the personal values) under "Tools" in this file.
- Add each gap you find to "What is missing".

Done when: "Tools" is filled in, and questions 2 to 8 have an answer.

## Step 1b: deeper inspection (same session, read-only)

For each answer, write the fact here. Never write personal values (amounts, names, card numbers).

Format (all tools):

1. Does each tool return JSON (`structuredContent`) or only text? Is there an output schema? The bridge must parse it.
2. Time each call. We need to know if a nudge can wait for a live call.

Dining (golden path steps 3 to 5):

3. Omnisearch: which inputs does it take? Does it accept a place, a cuisine or a location?
4. Get restaurant by name: is the match exact or fuzzy? Does it return an id, address, lat and lng, cuisine, price range, booking platform (Resy, OpenTable, SevenRooms)? Does it show a Neighborhood partner flag or points rate?
5. Try "Get restaurant by name" for all 11 of our partners. How many does it find? Which ones?
6. Get reservation availability: inputs (id, date, time, party size)? How many days ahead? What does a time slot look like?
7. Make reservation: read the input schema only. Do not call it. Does it need a slot token, a card on file or a phone number? Does it show a deposit, cancellation policy or no-show fee?
8. Get latest reservations: does it show past bookings? Can we learn favorite restaurants from it?

Taste profile (golden path step 2):

9. Transactions: which fields? Merchant name, category code, amount, time, location? How far back? Paging?
10. Can a transaction merchant name be matched to a restaurant by name?
11. Spend summary: which categories? Is dining one of them?
12. Get loyalty activity: does it show Neighborhood dining earnings with the restaurant name and multiplier? If yes, it is a real partner-rate source.
13. Get loyalty user: does it give points, tier and progress to the next tier?

Offers (golden path step 6):

14. Get offers and Get cardholder offers info: are any offers for dining or for a place in Chelsea or the West Village?

Errors and limits:

15. Call "Get restaurant by name" with a name that does not exist. Write the error shape.
16. Count the calls one walk needs (places times tools). Compare with 60 each minute.

Team:

17. Which teammates have a Bilt Card? Transactions need one. Does a second account return `[ACCESS_NOT_ENABLED]`?

Demo (for later, with care):

18. Find 2 restaurants on the walk route that are bookable on Sunday morning or at the demo time, with free cancellation. Do not book yet.

## Questions for Bilt staff (the MCP cannot answer)

- Can you add our Netlify return address to the hackathon client, so sign-in works on the website?
- Is a read-only scope possible?
- Can we make a real booking in the demo and cancel it after? Any rule about no-shows?
- Which point value should we show?
- Is there a source of Neighborhood partner rates and perks that we may use?
- Which merchant is Checkout pinned to, and what can we put in the cart?

## Step 2 and later (draft, after step 1)

How it plugs in without breaking anything:

- Additive and optional. A switch `VITE_BILT_MCP`: when it is off, or the bridge is unreachable, the app uses today's setup and simulated member. A new env variable needs team approval.
- Bridge on the laptop, because sign-in returns only to localhost. It signs in, refreshes tokens, calls the MCP, caches results, and calls Checkout with the secret from a local `.env`. The phone reaches it through a tunnel protected by a shared secret.
- Profile, not raw data. Transactions become a `MemberProfile` one time. Raw transactions are not stored.
- Optional ranking input: `rank(places, profile?)`. With no profile, the output is the same as today. A test proves it.
- Do not call the MCP on each GPS update. Search once for each area every few minutes, and cache.

## Requests

- Rasul (file, change, reason):
  - A new `bridge/` folder, for the laptop bridge.
  - Any new package in `package.json`.
  - Empty variable names in `.env.example` (for example `VITE_BILT_MCP`).
  - `.gitignore`: add `samples/`. Reason: raw MCP outputs hold real personal data, and the repo is public.
  - `data/partners.csv`: updates from real MCP restaurant results.
  - App sign-in is separate from Bilt sign-in. Tell me the member id your sign-in gives.
- Team (standup): agree to use real data from our own Bilt accounts. Update `SCOPE.md`.
- Bilt staff: can they add our Netlify return address to the client? How does restaurant search take a location?

## What is missing (for the Bilt bonus)

- No Neighborhood partner data (points rates, perks) in the MCP.
- No merchant-side or aggregate data, so offers and results stay simulated.
- No restaurant search by location. Dining tools find a restaurant only by name. An app must bring its own place list and look up each name.
- "Make reservation" is not marked destructive, although it books a real table at once.
- Checkout covers one merchant and does not link to a reservation. Booking and paying are separate.
- Sign-in works only through localhost, not a deployed website.
- Only one scope (`member:account:manage`), which also allows actions. A read-only scope would let an app ask for less.
- Add what the step 1 calls show (transaction fields, history depth).

## Tools

71 tools. Display names from `/mcp` (Sat 9:20 p.m.). Exact tool names and inputs: fill in during step 1.

First 39 (marked: ★ the golden path needs it, ⚠ changes the account):

- Card: ⚠ Freeze bilt card, ⚠ Unfreeze bilt card, Get authorized users, Get balance transfer summary, Get bilt card account summary, Get bilt card application, Get bilt card delivery tracking, Get bilt card dispute initiation, Get bilt card scheduled payments, ★ Get bilt card spend summary, Get bilt card statement, ★ Get bilt card transactions, Get bilt cards.
- Points and account: Get point accelerator status, Get signup bonus balance, Get referral summary, Get bilt cash info, Get user credit score, ★ Omnisearch (Guess: one search across many areas, maybe restaurants).
- Fitness: Get fitness credit, Get fitness classes bookings, Get past fitness bookings, Get fitness class details, ⚠ Cancel fitness classes booking, Get classes at location, ⚠ Book fitness class.
- Travel: Get user trips, Get trip receipt, Get booking support link, Get travel bookings, Get travel refund status, Get flight booking details, Get flight status, Get airline credits, Get priority pass link, Get hotel booking details, Travel hotels get search autocomplete, Travel hotel search, Travel hotel room rates.

The other 32:

- Travel: Travel flights airport search, Travel flights search, Search airport lounges, Get trip advisor link.
- Offers: Get rent day links, Get rent day offers info, Get cardholder offers info, ★ Get offers.
- Points and loyalty: Get loyalty memberships, Get point transfer, Get status matches, Get status matches eligibility, Get transfer suggestions, ★ Get loyalty activity (Guess: earning history), Get loyalty credit, ★ Get loyalty user (Guess: points balance and tier), Get rent credit balance, Get transfer partners.
- Rent and mortgage: Get mortgage loans, Get mortgage loan info, Get rpps autopay, Get active invoices, Get all units, Get rent payment options, Get payment history v3, Get autopays, List my leases.
- Dining: ★ ⚠ Make reservation (marked "open-world", not "destructive", but it books a real table), ★ Get latest reservations, ⚠ Cancel dining reservation, ★ Get restaurant by name, ★ Get reservation availability.

Findings:

- No tool searches restaurants by location. Dining has only "by name" and "availability". Guess: Omnisearch may cover it. Step 1 must test Omnisearch with "Italian near Chelsea Market".
- No tool named "points balance" or "tier". Guess: "Get loyalty user" gives them.
- "Make reservation" is not marked destructive, but it acts at once. Our app must always ask the member first.

## Progress

- Sat 8:50 p.m.: checked the sign-in setup (see "Facts").
- Sat 9 p.m.: added the `bilt` connector (local scope). Created `samples/bilt/`, ignored locally. Sign-in not done yet.
- Sat, about 9:15 p.m.: Diana signed in through `/mcp` in a terminal. Status: connected and authenticated. The server has 71 tools. Next: step 1 in a new session.
