# Member app: Bilt layer (Bilt member MCP)

Owner: Diana. Status: step 1 and 1b done (Sat 10 p.m.). Step 2 design below, approved by Diana. Server parts build on Rasul's PR #28 (no separate bridge).
Source: Diana's handoff "Adding the Bilt layer to what we've built" (Sat Dec 12, evening), the Bilt track guide PDF, and https://mcp.bilt.com/docs.
Related: Rasul owns the landing page and app sign-in. This task does not build app sign-in.

## Why

The Bilt track asks for a working slice of a new Bilt product that uses the live Bilt member MCP (and Bilt Checkout). Judges score: a real member problem, how much works end to end, and whether Bilt would build it. Bonus: what is missing from the MCP or Checkout.

We pitch the app as an extension of Bilt Neighborhood OS, close to Bilt's "Dining and experiences" idea starter.

## Golden path, version 2 (from the step 1 results)

1. **Connect Bilt.** The member signs in with Bilt (Rasul's sign-in, on the laptop). The app shows tier, points and points to the next tier (`get_loyalty_user`).
2. **Real partners and rates.** Every few minutes, our function calls `omnisearch` with the position and `categories:["DINING"]`. Each Bilt result gives `is_dining_partner` and the real points rate ("3X"). The app matches each result to our place list by name. When Bilt is connected, the Bilt rate replaces our file rate.
3. **Taste.** The profile comes from the member's past bookings (`get_latest_reservations`, cuisine from `get_restaurant_by_name`). If the member has a Bilt Card, card transactions add to it. Without both, the app uses no profile (same ranking as today).
4. **Open table.** For the top partner ahead that books in the app (`booking.how: "in_app"`), our function calls `get_reservation_availability` for the next 2 hours.
5. **Nudge.** "St Tropez, 3X points, table for 2 at 10:00 p.m."
6. **Book.** The member taps Book. A confirm screen shows place, date, time and party size. Only after "Confirm" does our function call `make_reservation` (platform, party size, date, time, `merchant_catalog_id`, `type_id`). Test bookings are cancelled after.
7. **Confirmation.** `get_latest_reservations` shows the booking, with points and tier.

Cut for now: Bilt Checkout (merchant unknown, and it cannot link to a reservation). We list it under "What is missing".

Partner rates now come from Bilt. Only perks and offers on our side stay simulated.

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

### Step 1b answers (Sat Dec 12, about 10 p.m., read-only calls only)

Raw outputs: `samples/bilt/1b-*.json` (local only). Long `model_guidance` text is left out of the samples.

Main result: Diana's account has no Bilt Card, no points and no history. The dining tools work well. The member data tools return nothing for this account.

1. Format: every tool returns one JSON string as text content: `{success, data, message, model_guidance[]}`. A decline is `{success:false, error, error_code}`. The tool list shows input schemas only, no output schema. Guess: no `structuredContent`, because the client showed only text. The bridge must `JSON.parse` the text and drop `model_guidance`.
2. Time: Omnisearch with lat and lng took about 4 s from call to result, with client overhead. The first Omnisearch took about 12 s, with model overhead. Guess: each call is 1 to 4 s on the server. Do not wait for a live call on each GPS update. Cache for each area.
3. Omnisearch: yes, it finds restaurants by location. Inputs: `query` (cuisine and wishes in free words), `categories:["DINING"]`, `location_name` or `latitude` + `longitude`, `page_size`. "Italian near Chelsea Market" gave 20 Italian places near Chelsea Market and the West Village, closest first, `more_available:true`. Each result has `merchant_catalog_id`, name, description, address (street, neighborhood), phone, `offers[]` with the points rate (for example `value:"3X"`, `value_type:"EARN_POINTS"`, `earned_with:"with any linked card"`), and `ranking.why` ("0.1 mi away", "similar to places this member books"). With lat and lng it also gives `distance_miles`. It gives no lat and lng, no cuisine field, no price, no rating and no open times.
4. Get restaurant by name: the match is partial, not fuzzy. "Cappone's" matches, "CAPPONE'S SALUMERIA" does not. "Le B" matches "Le B.", "LE B NYC" does not. `location_name` changes which branch comes first. Fields: `merchant_catalog_id`, `cuisine`, `rating`, `price_range`, address, `distance_miles`, phone, description, `is_dining_partner` (true or false), `linked_card_earns_points`, `has_mobile_checkout`, `offers[]` (points rate), `booking {how: in_app | external | no_times | not_offered, url?, times[3 soonest], more_times_available}`. No lat and lng. The platform shows only in `booking.url` (resy.com or opentable.com).
5. Our 11 partners: all 11 found. Two needed a shorter name. Bilt marks 5 as dining partners and 6 as not partners:

   | Our name | Bilt match | Partner | Points | Booking |
   |---|---|---|---|---|
   | DO NOT DISTURB | Do Not Disturb | no | none | in_app |
   | LE B NYC | not found. "Le B" finds "Le B." | no | none | external (OpenTable) |
   | ST. TROPEZ | St Tropez West Village | yes | 3X | in_app |
   | DANTE APERITIVO | Dante Aperitivo | no | none | external (Resy) |
   | CAPPONE'S SALUMERIA | not found. "Cappone's" finds Cappone's Italian Sandwich Shop and Salumeria | yes | 3X | no_times |
   | MARY'S FISH CAMP | Mary's Fish Camp | no | none | external (Resy) |
   | CLEO | Cleo (cuisine "*") | no | none | external (Resy) |
   | STAFILI WINE CAFE | Stafili Wine Cafe (West Village). With "New York" it finds the TriBeCa branch first. | yes | 3X | external (Resy) |
   | THE DINING ROOM AT RH GUESTHOUSE | The Dining Room at RH Guesthouse New York | no | none | in_app |
   | SERAFINA | Serafina Meatpacking (also LIC and Tenafly) | yes | 1X, plus mobile checkout | in_app |
   | LA DEVOZIONE | La Devozione | yes | 3X | external (Resy) |

   The ids are in `samples/bilt/1b-get_restaurant_by_name-partners.json`. Not-partner venues show only `BENEFIT_ACCESS` ("Access the concierge"), which earns no points.
6. Get reservation availability: inputs `merchant_catalog_id`, `start_time`, `end_time` (local time, no zone, in the future, window 12 hours or less), `party_size`. St Tropez, 2 people, 10 p.m. to 11:45 p.m. tonight: 6 slots. Slot: `{time:"10:00 PM", raw_time:"22:00:00", raw_date:"2026-12-12", platform:"open_table", type_id:"1", reservation_attributes:["indoor"]}`. Resy slots have `booking_url` and no `type_id`. Top level: `has_availability`, `reservation_platform`, `booking_url`, `platform_info.{open_table|resy}.booking_method` ("api" or "redirect"). Optional: `requires_credit_card` on a slot, `redirect_reason`, `availability_last_updated`. Only `booking_method:"api"` can be booked with `make_reservation`. Resy is always redirect. Days ahead: not tested.
7. Make reservation (schema only, not called): required `platform`, `party_size`, `reservation_date`, `reservation_time`. Optional `merchant_catalog_id`, `merchant_id`, `type_id`, `reservation_id`, `table`, `reservation_attribute`, `duration`, `first_name`, `last_name`, `phone`, `notes`. No card field. No deposit, cancellation or no-show field in the input. The description says: "The first call books — there is no confirm step on this server".
8. Get latest reservations: no input. This account has none. Documented fields: `reservation_id`, `status`, `platform`, `reservation_details {restaurant_name, reservation_date, reservation_time, party_size, timezone}`, `cancellation_cut_off_time`. Guess: it shows upcoming bookings only, so it is a weak source for favorites.
9. Transactions: this account returns `{success:false, error_code:"CARD_NOT_FOUND"}`. Documented row fields: `transactionId`, `date`, `merchant`, `amount`, `kind`, `category`, `mcc`, `cardholder`, `postedDate`, `points_eligible`. No location. Up to 12 months back. Paging with `offset` and `next_offset`. Aggregates include `net_spend_by_category` and `net_spend_by_merchant` (top 25). Filters: `merchant_filter`, `cardholder_filter` (substring).
10. Match merchant to restaurant: not tested (no rows). Guess: card descriptors differ from venue names. Use `merchant_filter` with a short name, or the partial match in item 4.
11. Spend summary: `CARD_NOT_FOUND` here. It splits housing and non-housing spend only. Dining is not a category.
12. Loyalty activity (last 3 months): 0 entries for this account. Documented fields: `title`, `datetime`, `category`, `totalPoints`, `transactionAmount`, `benefits[]`, and `summary.top_merchants`. Guess: Neighborhood dining earnings show as entries titled with the restaurant. Not proven. We do not need it for partner rates, because Omnisearch and Get restaurant by name give the rate.
13. Get loyalty user: yes. `currentTierName`, `nextTierName`, `tierPoints`, `availablePoints`, `nextTierPointThreshold`, `nextTierSpendThreshold`, `biltCashCents`, `numberOfTransactions`.
14. Offers: `get_offers` returns `cardholder` (20 offers, all `BENEFIT_ACCESS`, no value) and `rent_day` (2 offers, one is a member dining experience in NYC on Dec 31). None is for a place in Chelsea or the West Village. Place offers are in the restaurant results (`offers[]`), not here.
15. Name not found: `{success:true, data:{merchants:[], total:0}, message:"No venue matched that name near the location searched..."}`. It is not an error.
16. Calls for one walk: 1 Omnisearch with lat and lng every few minutes, plus 1 availability call for each of the top 3. That is about 4 calls each refresh, far below 60 each minute.
17. Team: Diana's account has no Bilt Card (`CARD_NOT_FOUND`, not `[ACCESS_NOT_ENABLED]`). We need a teammate with a Bilt Card for the taste profile, or we keep the simulated profile.
18. Not done yet. Tonight, St Tropez (3X, OpenTable "api") has open tables for 2 from 10 p.m. RH Guesthouse and Serafina Meatpacking are also in_app.

Step 1 questions: 2 = item 13. 3, 4 = items 9, 11 (no card). 5 = item 12. 6 = items 3 to 6. 7 = item 14. 8 (Checkout merchant): not answered. No MCP tool covers Checkout, and this session did not open the PDF.

## Questions for Bilt staff (the MCP cannot answer)

- Can you add our Netlify return address to the hackathon client, so sign-in works on the website?
- Is a read-only scope possible?
- Can we make a real booking in the demo and cancel it after? Any rule about no-shows?
- Which point value should we show?
- Is there a source of Neighborhood partner rates and perks that we may use?
- Which merchant is Checkout pinned to, and what can we put in the cart?

## Step 2: design

### Rules (unchanged)

- Additive and optional. When the member is not signed in with Bilt, or a Bilt function fails, the app works as today.
- Profile, not raw data. Raw transactions and reservations are not stored.
- Optional ranking input: done (`RankContext.profile`, commit 7290112). With no profile, the output is the same as today. A test proves it.
- Do not call the MCP on each GPS update. One `omnisearch` for each 150 m moved or each 3 minutes. Cache results.

### Server: use Rasul's Bilt sign-in (PR #28), no separate bridge

Rasul's PR #28 (branch `t3/947e5ea0`, open Sat 10:15 p.m.) already has:

- Sign in with Bilt: OAuth PKCE (`/api/bilt/login`, `/callback`). The app runs with `netlify dev --port 45454`, so the Bilt return reaches our own function.
- Tokens on the server, encrypted (`BILT_TOKEN_KEY`). Session cookie. Member id `web_bilt_<sub>`.
- `lib/bilt/mcp.ts`: `McpClient` with `initialize`, `listTools`, `callTool`.
- Token refresh inside `syncMember` (`lib/bilt/server.ts`).
- A read-only sync of up to 20 tools into `bilt_snapshot`. `GET /api/me`, `POST /api/me/refresh`, `GET /api/me/context`.
- `/account` page. "Try the demo account" with fake data. `FAKE_BILT=true` uses fixtures.
- `SCOPE.md` now puts real Bilt member data in scope.

What the golden path still needs on the server (request to Rasul, `lib/bilt/**` and `netlify/functions/**` are his):

1. A helper that gives a fresh access token for a member: take the refresh part out of `syncMember`, for example `memberMcp(memberId)`.
2. `GET /api/bilt/nearby?lat&lng`: calls `omnisearch` with `categories:["DINING"]`, `latitude`, `longitude`, `page_size: 20`. Returns the raw `merchants` array (the app parses it with `toBiltVenue`). Fake mode: fixture merchants.
3. `GET /api/bilt/availability?catalogId&party&from&to`: calls `get_reservation_availability`. Fake mode: fixture slots.
4. `POST /api/bilt/book`: calls `make_reservation` only when the body has `confirm: true`. Logs each call. Fake mode: a fake success, never a real call. This is the only write tool the app may call.
5. The sync must include `get_loyalty_user` and `get_latest_reservations`, so the app can show tier and build the taste profile from `/api/me/context`.

Position note: `/api/bilt/nearby` sends the member's position to our function on the laptop, and the function sends it to Bilt. This changes "no position leaves the phone". The Connect step must say "Bilt search uses your location".

### App (`src/member/**`, Diana's files)

- `bilt/client.ts`: calls `/api/me/context` and the three `/api/bilt/*` functions. Every call has a 3-second timeout. A failure gives "not connected".
- `bilt/match.ts`: matches Bilt results to our places by name (lower case, drop "the", "nyc", "salumeria" style suffixes, partial match on the first word or two) and by street. Vitest with the 11 partner names from step 1b.
- `bilt/useBilt.ts`: status, member, nearby (with the move and time rules), profile.
- Bilt rates replace file rates in `nearby.ts` when connected. Places that Bilt marks as not partners lose their file rate.
- "Connect Bilt" card on the Nearby screen, with tier and points after sign-in.
- Book flow: the nudge gets "See tables". A sheet shows slots. A confirm screen shows place, date, time, party size, and "This books a real table." Then `POST /bilt/book`.

### Demo

- Run the app with `netlify dev --port 45454` on the laptop, signed in with Bilt. Use a replay of the recorded walk. The phone walk video stays as it is.
- Before the demo, pick a place with `booking_method: "api"` (St Tropez, Serafina Meatpacking). Book for 2, then cancel at once in the Bilt app.

### Order

1. Done: `bilt/match.ts` and tests (commit 263ee78).
2. `bilt/client.ts` and `useBilt.ts` against the function shapes above, tested with fakes.
3. Server functions (Rasul, or Diana with Rasul's OK).
4. Connect card, rates, then the book flow.
5. End-to-end test on the laptop.

## Requests

- Rasul (file, change, reason):
  - The 5 server items under "Server" above (helper, three functions, sync tools).
  - Any new package in `package.json`.
  - Empty variable names in `.env.example` (for example `VITE_BILT_MCP`).
  - `.gitignore`: add `samples/`. Reason: raw MCP outputs hold real personal data, and the repo is public.
  - `data/partners.csv` and the partner migration: Bilt says only 5 of our 11 are dining partners, all at 3X except Serafina Meatpacking (1X). Do Not Disturb, Le B., Dante Aperitivo, Mary's Fish Camp, Cleo and RH Guesthouse are not partners. Our file has 4X for 4 places. Reason: the demo must not show wrong Bilt rates to Bilt judges.
  - App sign-in is separate from Bilt sign-in. Tell me the member id your sign-in gives.
- Team (standup): agree to use real data from our own Bilt accounts. Update `SCOPE.md`.
- Bilt staff: can they add our Netlify return address to the client? Which merchant is Checkout pinned to?
- A teammate with a Bilt Card: one read-only run of `get_bilt_card_transactions`, to see real fields for the taste profile.

## What is missing (for the Bilt bonus)

- Corrected Sat 10 p.m.: the MCP does give partner points rates (`offers[].value`, for example "3X") and `is_dining_partner`. Omnisearch does search by location (`location_name` or lat and lng).
- No lat and lng on any restaurant. A map needs geocoding of the street address.
- Omnisearch has no filter or sort by points rate. Its guidance says so.
- Omnisearch gives no open times. Each place needs its own availability call. The tool descriptions name `discover_restaurants_with_availability` and `verify_merchant_offers`, but these tools are not in the 71.
- Name lookup is partial, not fuzzy: "CAPPONE'S SALUMERIA" and "LE B NYC" find nothing.
- Most of our partners book through Resy, which is redirect-only. `make_reservation` books only OpenTable or SevenRooms slots (`booking_method:"api"`).
- No output schema and no `structuredContent` (Guess). Each output is a JSON string with long `model_guidance` text for a chat model, not for an app.
- A member without a Bilt Card gets `CARD_NOT_FOUND` for transactions and spend summary. The taste profile needs a cardholder.
- Spend summary has no dining category, only housing and non-housing.
- No merchant-side or aggregate data.
- "Make reservation" is not marked destructive, although it books a real table at once. Its description says "there is no confirm step on this server".
- Checkout covers one merchant and does not link to a reservation. Booking and paying are separate.
- Sign-in works only through localhost, not a deployed website.
- Only one scope (`member:account:manage`), which also allows actions. A read-only scope would let an app ask for less.
- Add what the step 1 calls show (transaction fields, history depth).

## Tools

71 tools. Display names from `/mcp` (Sat 9:20 p.m.). Exact names are snake_case, for example `get_restaurant_by_name`.

Exact names and inputs for the golden path (checked Sat 10 p.m.). `?` means optional. Most tools also take an optional `status_messages: string[]`, not listed here.

- `omnisearch`: `query` (string), `categories?` (string[], use `["DINING"]`), `location_name?`, `latitude?`, `longitude?`, `page_size?`.
- `get_restaurant_by_name`: `name`, `location_name?`, `result_limit?` (default 1).
- `get_reservation_availability`: `merchant_catalog_id`, `start_time`, `end_time` (local `YYYY-MM-DDTHH:MM:SS`, window 12 hours or less), `party_size` (all required).
- ⚠ `make_reservation` (schema read only): `platform` ("open_table", "sevenrooms" or "resy"), `party_size`, `reservation_date`, `reservation_time` (required). `merchant_catalog_id?`, `merchant_id?`, `type_id?`, `reservation_id?`, `table?`, `reservation_attribute?`, `duration?`, `first_name?`, `last_name?`, `phone?`, `notes?`.
- `get_latest_reservations`: no input.
- `get_bilt_card_transactions`: `card_id?`, `start_date?`, `end_date?` (ISO 8601 UTC, 12 months maximum), `merchant_filter?`, `cardholder_filter?`, `offset?`.
- `get_bilt_card_spend_summary`: `card_id?`, `start_date?`, `end_date?` (YYYY-MM-DD), `statement_id?`. No `status_messages`.
- `get_loyalty_user`: no input.
- `get_loyalty_activity`: `month?` + `year?`, or `start_date?` + `end_date?` (ISO 8601), `category?`, `title_contains?`.
- `get_offers`: `sections?` (`["cardholder"]`, `["rent_day"]`, or both). No `status_messages`.
- `get_cardholder_offers_info`: no input. Same list as the `cardholder` section of `get_offers`.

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

- Omnisearch does search restaurants by location, with points rates (tested Sat 10 p.m., see "Step 1b answers").
- "Get loyalty user" gives points and tier (tested).
- "Make reservation" is not marked destructive, but it acts at once. Our app must always ask the member first.

## Progress

- Sat 8:50 p.m.: checked the sign-in setup (see "Facts").
- Sat 9 p.m.: added the `bilt` connector (local scope). Created `samples/bilt/`, ignored locally. Sign-in not done yet.
- Sat, about 9:15 p.m.: Diana signed in through `/mcp` in a terminal. Status: connected and authenticated. The server has 71 tools. Next: step 1 in a new session.
- Sat Dec 12, about 10 p.m.: step 1 and step 1b done, read-only (about 20 calls, no action tool). Omnisearch searches by location and gives points rates. All 11 partners found, 5 are Bilt dining partners. Diana's account has no Bilt Card, so transactions and spend summary return `CARD_NOT_FOUND`. Open: Checkout merchant (question 8), demo slots (item 18), a teammate with a Bilt Card (item 17). Raw outputs in `samples/bilt/1b-*.json`.
- Sat, about 11:30 p.m. (branch `diana/bilt-live`, PR on top of Rasul's PR #28): built the live Bilt layer.
  - Server: `freshAccessToken()` taken out of `syncMember` (same behavior). `lib/bilt/live.ts` and `netlify/functions/bilt-live.ts`: `GET /api/bilt/nearby`, `GET /api/bilt/availability`, `POST /api/bilt/book` (needs `confirm: true`). Demo account and `FAKE_BILT=true` use fixtures and never call Bilt.
  - App: `src/member/bilt/` (client, search timing, member card, book card, taste profile from reservations). The Nearby list uses Bilt rates when signed in with Bilt.
  - Browser test with `FAKE_BILT=true` under `netlify dev --port 45454`: sign-in, member card (tier, points, tier progress), Bilt match on Ruby's Kitchen, open tables, confirm step, demo booking. One Bilt search for one position.
  - Not tested: a real Bilt account (needs Diana's phone sign-in). `make_reservation` was never called.
  - Local setup: `.env` from `.env.example` with `FAKE_BILT=true` and a new `BILT_TOKEN_KEY`. Migrations 0001 to 0007 applied to the local database.
