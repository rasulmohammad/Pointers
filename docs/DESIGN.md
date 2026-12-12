# Project design overview (app name TBD)

Dec 12, 2026 · @Diana

## Summary

The app (name TBD) is a browser web app that shows Bilt members the most rewarding restaurants around them as they walk, and gives Bilt merchants AI-suggested offers aimed at the customers an offer will actually bring in. We are building it for eeg/hack at Bilt HQ (Dec 11 to 13, 2026); the Devpost submission and 3-minute video are due Sunday at 8:00am.

**One-line pitch:** Bilt has 50,000+ partner merchants on a map nobody opens while walking. We bring members through the door during a merchant's slow hours, and shows every member what a visit is worth to them.

**Naming:** in this document, "the app" is our product. Photon is only the outside service that sends text messages. Photon is not our app.

The app has two sides, with Bilt in the middle:

| Side | Who uses it | What it does |
| --- | --- | --- |
| Member app ("Bilt Neighbors") | Bilt members walking in a neighborhood | Ranks nearby restaurants by total reward: Bilt points, the member's own card rewards, free perks and personal offers. When something worth stopping for is ahead, the member gets an in-app pop-up and, if they opt in, a text message sent through Photon (an iMessage, WhatsApp and Telegram messaging service). |
| Merchant console | Owners and managers of Bilt partner restaurants | Suggests which customer groups to target (for example, lapsed regulars nearby during a slow hour), with the offer, expected cost and expected return. The merchant approves offer rules once; The app delivers matching offers to members. |
| Bilt (behind the scenes) | Bilt's data and AI layer | Holds member data, matches offers to members, and never shows merchants who a member is or where they are. |

**What makes it different from what Bilt has today**

- **Live, while walking:** recommendations react to where a member is walking right now, not only where they live.
- **Uplift, not just likelihood:** merchant suggestions target people the offer moves, not people who were coming anyway.
- **One number per place:** Bilt perks and the member's own card rewards are combined into one estimated dollar value.

We position the app as an extension of Bilt Neighborhood OS, not a competitor to it.

## Problem and evidence

Bilt's neighborhood rewards are valuable but invisible at the moment that matters: when a member is on the street deciding where to go. Merchants pay to reach those members, but have no simple way to reach the right ones at the right hour.

**Member side: rewards are hard to see while walking**

- Bilt's partner network is large: 50,000+ merchants with Neighborhood Benefits ([Bilt](https://www.bilt.com/neighborhood)).
- Finding them is pull, not push. The [Neighborhood Map](https://newsroom.biltrewards.com/introducing-the-best-way-to-find-your-neighborhood-benefits) shows partners only when a member opens the app and looks.
- The rules are confusing. Of 20,000+ dining partners, only those using Bilt mobile checkout accept Bilt Cash, which led a fan to build their own map ([PeerPush](https://peerpush.com/p/bilt-dining-restaurants-map)). Some restaurants earn only after a member turns on all restaurant rewards ([Bilt support](https://support.biltrewards.com/hc/en-us/articles/14356202830989-Neighborhood-Benefits-Dining)).
- Card rewards depend on a hidden merchant category code that members can't see before paying ([NerdWallet](https://www.nerdwallet.com/blog/credit-cards/merchant-category-codes-credit-card-rewards/)).
- Card-picker apps exist ([CardPointers](https://cardpointers.com/apps/iphone/)), but none combine Bilt perks with the member's own cards.

**Merchant side: paying for reach, missing the moment**

- Bilt sells Neighborhood OS to merchants at a listed $495 per month, plus an optional $195 marketplace subscription ([View from the Wing](https://viewfromthewing.com/new-bilt-deals-with-hyatt-marriott-and-sports-team-reveal-bigger-bet-on-rewards-across-your-whole-neighborhood/)).
- Bilt's own merchant pitch is filling empty tables, for example a slow Tuesday, by reaching people in nearby buildings (same source).
- Bilt claims members spend 15%+ more per visit at partners ([Bilt merchant page](https://pages.biltrewards.com/neighborhood-lp)). That only pays off if members actually walk in.
- Discounts given to people who were coming anyway are wasted money. Merchants need to know who an offer moves.

**What we heard on site:** Bilt employees told us location is likely our biggest hurdle. Our design answers this by predicting from home neighborhood and visit history first, and using live location only as an opt-in layer (see Location design).

## Users and personas

The app serves three users: the member who walks, the merchant who wants them in the door, and Bilt, which sits between them and holds the data. The personas below are working assumptions for design, not research findings.

| Persona | Who they are | What they want | What frustrates them | What the app gives them |
| --- | --- | --- | --- | --- |
| Maya, the walking member | Bilt member, late 20s, rents in the West Village, links 2 to 3 cards to Bilt, eats out several times a week | Good food nearby, and to feel her spending is working for her | Doesn't know which places are partners or which card to use; never opens the map on the street | A ranked list of nearby spots by total reward, and one well-timed nudge when something is worth a stop |
| Dev, the new neighbor | Just moved into a Bilt building, doesn't know the area yet | To find his regular spots fast | Too many options, no idea which ones reward him | New-neighbor perks and a short list of partners near home |
| Rosa, the merchant | Owns a 40-seat West Village restaurant on Neighborhood OS | Fill slow afternoons and win back regulars without cutting prices for everyone | Pays a monthly fee but can't see who it brings in; no time to manage campaigns mid-shift | Offer suggestions with cost and expected return, rules she approves once, and a results count she can trust |
| Bilt | Platform and data owner | More member engagement, merchant retention and proof of ROI for Neighborhood OS | Members don't see benefits in the moment; merchants question value | A surface that turns its partner network into walk-ins, while keeping member data inside Bilt |

**Primary demo user:** Maya, walking from Chelsea Market to Pier 57. **Primary merchant:** Rosa, a West Village partner restaurant.

## Goals, non-goals and success criteria

The hackathon goal is a working, believable end-to-end demo of both sides, recorded on a real walk, that a Bilt judge would see as an extension of Neighborhood OS.

**Goals for this weekend**

1. A member can open the web app, allow location, and see nearby restaurants ranked by total reward that update as they walk.
2. When a high-value place is ahead, the member gets an in-app pop-up and, if opted in, a text message through Photon.
3. A merchant can see AI-suggested offers for customer groups, approve an offer rule, and see the resulting offer appear for a member.
4. Every suggestion explains why, in one plain sentence.
5. A results view shows offers sent, redeemed and estimated spend.
6. A 3-minute video tells the story without anyone explaining it.

**Non-goals (this weekend)**

- Real Bilt member or transaction data. We use simulated members and say so.
- Background location tracking. That needs a native app; we describe it as the production path. Text messages through Photon cover phone alerts this weekend.
- Real payments, real offers or anything that charges money.
- Trained machine learning models beyond simple scoring.
- Coverage beyond one neighborhood (Chelsea and the West Village).

**Success criteria**

| Area | Demo target | Long-term target (if Bilt adopted it) |
| --- | --- | --- |
| Reliability | The walk demo runs start to finish with no crash; a replay mode exists as backup | App works across NYC with live partner data |
| Speed | Ranked list updates within 2 seconds of a location change | Same, at city scale |
| Clarity | An outsider can say who it is for within 30 seconds of the video | Members understand reward value without reading rules |
| Explainability | Every merchant suggestion shows a reason and an expected cost and return | Same, measured against real redemptions |
| Privacy | Merchants never see a name or live location in any screen | Passes Bilt privacy and fair-lending or fair-housing review |
| Merchant value | Results view shows sent, redeemed and spend for simulated offers | Measured lift in visits versus a holdout group |

## Scope for the hackathon MVP

We ship the smallest version that proves the loop: member sees value, merchant suggests an offer, member gets it, merchant sees the result. Everything else is cut or mentioned as next steps.

| Feature | Side | Priority | Why |
| --- | --- | --- | --- |
| Live location with browser geolocation | Member | Must | Core of the walk demo |
| Nearby list and map ranked by total reward | Member | Must | The main member value |
| In-app pop-up for places ahead | Member | Must | The memorable moment; Vert track |
| Place card: Bilt points, best card, perk, offer, open now | Member | Must | Shows what a visit is worth |
| Simulated members, visits and offers in a database | Both | Must | Powers every suggestion |
| Customer-group suggestions with reason, cost and expected return | Merchant | Must | The merchant value |
| Offer rules: approve once, auto-deliver within limits | Merchant | Must | Fixes the timing problem |
| Results view: sent, redeemed, spend | Merchant | Must | Proves merchant value |
| Demo mode: record and replay a walking route | Member | Must | Protects the video from bad GPS |
| Nightly String refresh of public partner and specials pages | Backend | Nice | String track; real data feel |
| AI-written nudge messages and suggestion reasons | Both | Nice | Polish; Netlify AI Gateway |
| Dollar value instead of points | Member | Nice | Easy and clearer |
| Walk mode toggle and daily notification limit | Member | Nice | Answers the spam question |
| Text-message nudges through Photon (opt-in) | Member | Must | Real phone alerts without building a native app |
| Uplift model trained on holdout data | Merchant | Cut | Describe as the production approach |
| Whop checkout for merchant boosts | Merchant | Cut | Forced fit; costs hours |
| Errand route planner, new-resident welcome walk | Member | Cut | Mention under what's next |

## User flows

The merchant acts once, ahead of time; the member's walk triggers everything after that. Merchants never approve offers person by person, because a member walking past cannot wait for a busy owner to answer.

&#91;embedded content: user flows · merchant, backend and member lanes\]

The merchant's rule and the member's "near partner" event meet in the backend, which sends the nudge and later reports the redemption back to the merchant.

**Member flow**

1. Opens the link, picks linked cards by name, taps "Show rewards near me" and allows location.
2. Optionally adds a phone number and opts in to text nudges.
3. Walks with the app open; the list and map re-rank as positions arrive.
4. A partner with high value appears ahead; the phone sends a near-partner event.
5. Receives an in-app pop-up and, if opted in, a Photon text with the reason and estimated value.
6. Walks in and pays with a linked card; the visit is recorded (simulated in the demo).

**Merchant flow**

1. Opens the console and sees today's forecast with slow hours marked.
2. Reviews suggestion cards: group, reason, offer, expected cost and return.
3. Approves, edits or skips; an approval becomes a rule with hours and a daily limit.
4. Later, checks results: offers sent, redeemed, estimated spend and cost.

## Screens and user experience

The member side is a mobile-first web page built for one-handed use while walking; the merchant side is a desktop dashboard built for a two-minute check between rushes. Both follow one rule: show one clear answer first, details on tap.

**Member screens**

| Screen | What it shows | Key interaction |
| --- | --- | --- |
| Welcome and setup | Pick linked cards by name (never card numbers), allow location, optional phone number for text nudges | Three steps, under 60 seconds |
| Nearby | Map on top, list below, each place ranked by estimated dollar value | List re-sorts as the member walks |
| Place card | Bilt points rate, best card to use, free perk, personal offer, open now, distance | Tap "Take me there" or "Not today" |
| In-app pop-up | One short nudge for a place ahead | Show me, Not now, Don't ask here |
| Text message (Photon) | The same nudge as an iMessage or SMS when opted in | Reply YES for directions, STOP to opt out |
| Settings | Walk mode, daily nudge limit (default 3), quiet hours, text opt-in | Toggles only |

**Merchant screens**

| Screen | What it shows | Key interaction |
| --- | --- | --- |
| Today | Traffic forecast by hour, slow hours highlighted, active offers | Glance only |
| Suggestions | Cards per customer group: reason, offer, expected cost, expected return | Approve, Edit, Skip |
| Offer rule | Who (group), what (free item, bonus points or discount), when (hours), limit per day | Save rule |
| Results | Offers sent, redeemed, estimated spend, cost | Filter by rule and day |

**States we design for, not just the happy path**

- **Loading:** skeleton list, never a blank screen.
- **Nothing nearby worth a stop:** "Nothing worth stopping for right now. Enjoy the walk."
- **Location denied:** a search box for a neighborhood or address, so the app still works.
- **Low GPS confidence:** "Are you at Ruby's or Joe's?" instead of guessing.
- **Closed places:** hidden by default, shown greyed out with a toggle.
- **Offer used up:** the card says so instead of disappearing.

**Message voice**

Short, friendly, never pushy; one emoji at most; always a reason and a dollar value. Example text sent through Photon:

> 2 min ahead: Ruby's. About $4 back today (3x Bilt points plus your dining card), and a free dessert just for you until 5pm. Reply YES for directions.

**For the Vert UX track:** large tap targets for walking, readable contrast outdoors, one primary action per screen, and smooth list re-ordering so the member sees the ranking change as they move.

## System architecture

Everything runs on Netlify's free tier as one deploy: two browser apps call one set of Netlify Functions, which read and write one database and call three outside services.

&#91;embedded content: system architecture · 2 apps, Netlify backend, 3 outside services\]

The member app ranks places on the phone and sends only "near partner X" events; Functions decide on nudges, call AI Gateway for wording, and send texts through Photon, while a nightly scheduled function uses String to refresh partner and specials data.

**API endpoints (Netlify Functions)**

| Endpoint | Called by | Does |
| --- | --- | --- |
| GET /places?area | Member app | Returns all places in the walk area (Chelsea and the West Village) with partner rewards and today's specials (cached). The app loads them once and ranks them on the phone, so no position goes to the server |
| POST /event | Member app | Receives "near partner X" or "visited X"; decides on a nudge; sends Photon text if allowed |
| GET /suggestions?merchant | Merchant console | Returns customer groups with reason, offer, expected cost and return |
| POST /rules | Merchant console | Saves an offer rule (group, offer, hours, daily limit) |
| GET /results?merchant | Merchant console | Offers sent, redeemed, spend |
| Scheduled: refresh | Netlify, nightly | Fetches public pages with String, extracts with AI Gateway, writes partners and specials |

**Stack choices and trade-offs**

| Choice | Why | Trade-off we accept |
| --- | --- | --- |
| Web app, not native | Works from a link on any phone; no app store; fits the time | No background location; covered by Photon texts and the production plan |
| React with Vite, mobile-first CSS | Team familiarity, fast builds | None significant |
| Leaflet or MapLibre map with OpenStreetMap tiles | Free, no billing | Less polished than Google Maps |
| Turf.js for distance and bearing | A few lines for the "ahead" math | None |
| Netlify Functions plus Database | One platform, deploy previews, Netlify track | Free-plan credits; one overrun pauses all projects on the account |
| Nightly batch for String | Fast for users, cheap on credits | Specials can be up to a day old |
| Rules before models | Explainable, buildable tonight | Less accurate than learned uplift; named as the production path |

**What we would revisit at scale:** move scoring into Bilt's own data warehouse, replace the nightly batch with event-driven updates from transactions, add a native app for background location, and run uplift tests with holdout groups.

## Data model and data sources

The demo runs on public place data plus simulated members; every record that is simulated is flagged so the video and dashboard can say so. One shared schema is agreed in the first hour so the member app, merchant console and backend never disagree.

**Core records**

| Record | Key fields | Filled from |
| --- | --- | --- |
| place | id, name, address, lat, lng, cuisine, hours, health grade, source | NYC Open Data restaurant inspections |
| partner | place\_id, bilt\_points\_rate (1x to 3x), perk, accepts\_bilt\_cash, confirmed (yes/no), source\_url | Public Bilt pages via String, confirmed with Bilt staff where possible |
| card | id, name, earn rates by category (dining, grocery, other) | Public card pages, hand-checked |
| member | id, home\_lat, home\_lng, linked\_card\_ids, opted\_in\_texts, phone (demo only), simulated = true | Simulated generator |
| visit | member\_id, place\_id, timestamp, amount | Simulated generator |
| offer\_rule | merchant\_id, target\_group, offer\_type, offer\_value, hours, daily\_limit, status | Merchant console |
| offer | rule\_id, member\_id, sent\_at, channel (in-app or Photon text), redeemed\_at, spend | Backend |
| special | card\_or\_partner\_id, description, starts, ends, source\_url | String nightly refresh |

**Data sources**

| Source | What we take | Cost and access | Use |
| --- | --- | --- | --- |
| [NYC Open Data: restaurant inspections](https://data.cityofnewyork.us/Health/DOHMH-New-York-City-Restaurant-Inspection-Results/43nn-pn8j) | Every inspected NYC restaurant: name, address, cuisine, phone, grade, coordinates | Free, no key | Base place list for ZIP 10014 and Chelsea |
| Bilt public pages ([Neighborhood](https://www.bilt.com/neighborhood), [newsroom](https://newsroom.biltrewards.com/introducing-bilt-neighborhood-os)) | Named partners and reward types | Free; fetched with String | Partner list, confirmed with Bilt staff |
| [String](https://usestring.ai) | Fetches of public partner, card and specials pages | Free starter credit; ask reps for more | Nightly refresh (String track) |
| [Photon](https://photon.codes/) | Sends nudges as iMessage or SMS | Free tier; limited new conversations per day | Member text nudges |
| [Foursquare Open Source Places](https://docs.foursquare.com/data-products/docs/access-fsq-os-places) | Non-restaurant places (pharmacies, gyms) | Free with token | Optional |
| [Google Places API](https://developers.google.com/maps/billing-and-pricing/pricing) | Photos, hours | Free monthly cap per request type, then paid; needs billing | Optional; set a spending limit |
| Simulated generator | 200 members, 6 months of visits, personas | Our code | Merchant suggestions and member history |

**Matching partners to places:** join on normalized name plus street address, with fuzzy name matching; anything unmatched is reviewed by hand, and any reward we cannot confirm is labelled "estimated" in the app.

## Recommendation and prediction logic

The demo uses transparent scoring rules that anyone can read; the production path replaces them with learned models trained on real redemptions. Both sides predict mainly from where members live and where they have gone, so live location is a bonus signal, not a requirement.

**Member side: what is a place worth to this member right now?**

Each nearby place gets an estimated dollar value:

```latex
\text{value} = \hat{s} \cdot (r_{\text{bilt}} + r_{\text{card}}) \cdot v_{\text{point}} + \text{perk} + \text{offer}
```

where s-hat is the member's typical spend there (or the cuisine average), r is the points rate from Bilt and from the best linked card, v-point is an assumed dollar value per point (a setting, shown as an assumption), and perk and offer are their estimated dollar values. The ranking then favors places that are close, open and ahead of the walker:

```latex
\text{rank} = \text{value} \cdot e^{-d / d_0} \cdot \text{open} \cdot (1 + 0.5 \cdot \text{ahead})
```

where d is walking distance, d-zero is a distance scale (about 300 m), open is 1 or 0, and ahead is 1 when the place is within 45 degrees of the walking direction. A nudge fires only when value passes a threshold, the daily limit is not used up, and the member is in walk mode.

**Merchant side: who would this offer move?**

| Level | Method | In the demo? |
| --- | --- | --- |
| 1. Rules | Score recency, frequency and spend per member and merchant; assign groups such as lapsed regular, new neighbor, nearby in slow hour, close to a milestone | Yes |
| 2. Likelihood | Predict the chance a member visits in the next 7 days from distance to home, past visits, cuisine taste and usual times (logistic regression) | If time allows |
| 3. Members like you | Suggest places similar members love (collaborative filtering) | No; next step |
| 4. Uplift | Estimate the visits an offer adds compared to a holdout group that got no offer | No; production approach |

Each suggestion shows an expected net return:

```latex
\text{net} = (p_{\text{offer}} - p_{\text{no offer}}) \cdot \text{avg check} - p_{\text{redeem}} \cdot \text{offer cost}
```

In the demo the probabilities come from simple per-group assumptions written in one config file and shown on screen as estimates. In production they come from comparing members who got an offer with a randomly chosen holdout who did not.

**Explanations:** every suggestion carries a one-line reason built from the rule that fired, for example "14 lapsed regulars: each visited 5+ times, none in the last 4 weeks, all within a 10-minute walk." Reasons always describe a group, never one member. An AI call through Netlify AI Gateway may rephrase it, but the facts always come from the rule.

## Location design

Location is our biggest risk, so the app works without live location and gets better with it. In the browser, live location updates as the member walks only while the page is open and the screen is on; the demo is built around that limit.

**Four layers of location signal**

| Layer | Signal | Needs permission? | Demo | Production |
| --- | --- | --- | --- | --- |
| 1 | Home neighborhood from the member profile | No | Yes | Yes |
| 2 | Recent card transactions at partners (where they just were) | Already linked cards | Simulated | Yes |
| 3 | Live browser location while the app is open | Yes, on tap | Yes | Yes |
| 4 | Background location from a native app | Yes, "Always" | No | Yes |

**How live location works in the browser**

- The app calls the browser's geolocation watch function with high accuracy; it receives a new position every time the phone moves. The site must be served over HTTPS, which Netlify provides.
- The permission prompt is triggered by a button tap ("Show rewards near me"), never on page load, because Safari ignores prompts that are not tied to a tap.
- Each new position re-ranks places within about 400 m and checks which ones are ahead.
- **Ahead:** walking direction comes from the last few positions, not the compass; a place counts as ahead when it sits within 45 degrees of that direction. Below walking speed, the app falls back to plain distance.
- **Visiting, not passing:** staying within 25 m of a place for about 2 minutes counts as a visit; walking past does not.
- **Not sure which storefront:** when the reported accuracy is worse than about 30 m, the app asks the member to pick from the top 2 or 3 places instead of guessing.

**How text nudges reach the phone without a native app**

1. Matching runs in the browser: the phone works out which places are near and ahead.
2. Only an event such as "member 42 is near partner 7" goes to our server, not the raw route.
3. The server checks the nudge rules (value threshold, daily limit, quiet hours, opt-in).
4. If allowed, the server sends the message through Photon. It arrives as a normal text notification, even if the member has switched apps or locked the phone afterwards.

**Demo mode: record and replay**

- During a practice walk, the app saves every position with its timestamp.
- In demo mode it replays that route at real speed (or 2x) through the same code path as live GPS.
- The video can then be re-recorded at any time with identical results, and the live walk is never a single point of failure.

**Known limits:** GPS drifts 10 to 50 m between tall buildings and fails indoors (start filming outside Chelsea Market); the browser stops updating when the screen locks (set auto-lock to Never while filming); cold weather drains batteries (bring a power bank).

## Privacy, fairness and trust

Merchants never see who a member is or where they are; Bilt stays the only party holding member data. These rules are design requirements, and the demo shows them on screen.

| Principle | Rule in the product | How the demo shows it |
| --- | --- | --- |
| Merchants see groups, not people | Suggestions say "14 lapsed regulars nearby, about $45 average check for the group", never a name, address, live location or spending elsewhere | Merchant screens contain no personal fields at all |
| Location stays minimal | Raw routes and positions stay on the phone; places are loaded by area, not by position; the server receives only "near partner X" events, kept for 24 hours in production | A settings line: "Your route never leaves your phone" |
| Clear opt-in | Location, personalized offers and text messages are three separate opt-ins, each reversible | Setup screen with three toggles |
| Texts respect consent | Text nudges only after explicit opt-in with a phone number; STOP always works; daily limit and quiet hours apply | Reply STOP shown in the message footer |
| Fair targeting | Groups are built only from behavior (visits, timing, distance), never protected traits such as race, age or religion, or close stand-ins for them such as which building someone lives in | Rule list visible in the merchant console |
| No dark patterns | No fake urgency, no countdown pressure, always a "not interested" option | Message voice guidelines (see Screens) |
| Honest data | Simulated records are labelled; unconfirmed rewards are labelled "estimated" | Badges in both apps |
| Secrets stay on the server | String, Photon and AI keys live only in Netlify environment variables, never in browser code or GitHub | Code review before submission |

We are not lawyers; before any real launch, Bilt's legal and compliance teams would review text-message consent rules, location-data handling and fair-lending or fair-housing questions around personalized offers.

## Sponsor track strategy

We enter the Grand Prize, Bilt, Vert, Netlify and String, where the build uses each sponsor for real; we skip Whop and Peri unless a real fit appears. Track details come from the [event tracks page](https://hack.nyueeg.org/tracks/).

| Track | Prize | Fit | What we show the judges |
| --- | --- | --- | --- |
| Grand Prize | $3,500 + Bilt interviews | Strong | A two-sided product with a clear business case and a working walk demo |
| Bilt | $1,500 | Strong | Extends Neighborhood OS: turns the partner network into walk-ins and proves merchant return |
| Vert (best UI/UX) | $600 / $400 + interviews | Strong | One-handed walking UI, live re-ranking, friendly nudges, designed empty and error states |
| Netlify | $500 | Strong | Functions for the API, scheduled functions for nightly refresh, Database, Blobs cache, AI Gateway, deploy previews |
| String | Cash, dinners, internship interview | Medium | Nightly fetch of public partner, card and specials pages; a log comparing a plain fetch with String |
| Peri | Hiring-team intros | Only if real | Requires a real business contact and evidence; enter only if a nearby restaurant actually uses the merchant console |
| Whop | $1,000 / $750 / $250 | Weak | Skip; a forced checkout would cost hours and blur the story |

Photon is not a sponsor track, but its text messages make the demo feel like a real product on a real phone.

**Devpost checklist:** every teammate added, every entered track selected, "How we used Netlify" and "How we used String" sections with file paths, simulated data disclosed, video link under 3 minutes.

## Risks and mitigations

The three risks most likely to cost us the prize are a judge saying "Bilt already does this", a broken walk demo, and running out of time; each has a planned answer.

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Bilt judges see it as a copy of Neighborhood OS | Medium | High | Lead with what is new: live walking context, uplift targeting, one combined value; ask Bilt staff what they lack |
| Live GPS fails during filming | High | High | Demo mode replay; film outdoors; screen auto-lock off |
| Scope too big for the time left | High | High | Cut list agreed now; no new features after midnight; no code after 4am |
| Filming after dark shows closed places and empty streets | High | Medium | Film the walk this evening while places are open; filter by open now |
| Wrong reward shown for a place | Medium | High | Label unconfirmed rewards "estimated"; confirm partners with Bilt staff |
| Privacy concern about tracking and targeting | Medium | High | Groups not people; route stays on phone; three opt-ins; say it in the video |
| Photon setup or delivery issues | Medium | Medium | Photon texts are a must: set up first, test one message early, and fix delivery before 9pm; the in-app pop-up is a backup only while Photon is being fixed; mind the daily new-conversation cap |
| Free credits run out (Netlify, String, AI) | Medium | High | Cache AI answers in Blobs; nightly batch instead of live fetches; ask sponsor reps for credits; one stable production deploy |
| API keys leaked in browser code or GitHub | Low | High | Keys only in Netlify environment variables; .env in .gitignore |
| iPhone Safari location quirks | Medium | Medium | Permission on tap; test on iPhone and Android tonight |
| Teammates' code doesn't fit together | Medium | Medium | Shared schema in hour one; one owner per integration point |
| A teammate missing on Sunday morning | Low | High | Everyone must be at the table 10am to 12pm or the team cannot be judged; plan sleep shifts |
| Unclear rule on reusing older code | Low | Medium | Ask organizers on Discord before reusing boilerplate |

## Build plan and timeline

We have about 16 hours to the 8am deadline; the plan front-loads the risky parts (location, Photon, data) and stops all coding at 4am.

&#91;embedded content: build plan · 6 phases, 5 gates\]

Each gate must be met before the next phase starts: live location working on a phone by 6pm, the walk filmed by 9pm, no new features after 1am, no code after 4am, and the submission in by 8am.

**What each phase delivers**

| Phase | Deliverables |
| --- | --- |
| Foundations (Sat 4 to 6pm) | Shared schema; NYC restaurant data for the walk area; about 10 partners marked; 200 simulated members; Netlify deploy over HTTPS; one Photon test message sent; live location showing on a phone |
| Core loop (Sat 6 to 9pm) | Ranked list and map that re-sort while walking; place card; in-app pop-up; suggestion cards; offer rules saved; route recording for demo mode; walk filmed while places are open |
| Complete (9pm to 1am) | Photon text nudges end to end; results view; String nightly refresh; AI-written reasons; empty, error and low-confidence states; UX polish |
| Video (Sun 1 to 4am) | App re-recorded with demo-mode replay; side-by-side edit under 3 minutes; Devpost draft submitted by 2am |
| Buffer (Sun 4 to 8am) | Sleep in shifts; final Devpost update; video link checked; submitted before 8am |
| Judging (Sun 10am to 12pm) | Whole team at the table; phones charged; live demo plus replay ready; answers to the four judge questions |

**Roles (names to fill in)**

| Role | Owns | Hands off to |
| --- | --- | --- |
| Member app | Geolocation, ranking, map, list, place card, pop-up, demo mode | Video |
| Merchant console and UX | Suggestions, rules, results screens; visual polish for the Vert track | Video |
| Backend and data | Schema, NYC data import, simulated members, Functions, Database, scoring rules | Both apps |
| Integrations and story | Photon texts, String refresh, AI Gateway, Devpost write-up, video edit | Submission |

**House rules:** one shared schema, merged by 6pm; small commits to one main branch; secrets only in Netlify environment variables; test on an iPhone and an Android before 9pm.

## Demo video and pitch plan

Judges watch every video between 9 and 10am Sunday and pick only 10 to 15 teams to visit, so the video must win on its own in under 3 minutes. It shows a real walk from Chelsea Market to Pier 57, with the street and the app side by side.

| Time | Beat | What is on screen |
| --- | --- | --- |
| 0:00 to 0:20 | The problem | Walking past restaurants; "Bilt has 50,000+ partners. Nobody opens the map while walking." |
| 0:20 to 0:50 | Member value | App open, list ranked by dollar value, re-sorting as we walk |
| 0:50 to 1:20 | The nudge | A place ahead triggers the in-app pop-up and a Photon text arrives on the phone |
| 1:20 to 1:55 | Merchant side | Rosa's console: "Lapsed regulars nearby, slow hour. Offer a free dessert? Cost $6, expected $48." She approves a rule |
| 1:55 to 2:20 | The loop closes | The offer appears for the member; results show sent, redeemed, spend |
| 2:20 to 2:45 | Trust | Merchants see groups not people; route stays on the phone; data is simulated |
| 2:45 to 3:00 | Close | "An extension of Neighborhood OS that turns partners into walk-ins." Team names |

**Filming plan**

1. This evening, while places are open: practice walk with route recording on; then the real take with one phone filming the street and another screen-recording the app.
2. Edit side by side; add short captions for each beat.
3. Backup: re-record the app screen at night using demo-mode replay of the same route.
4. Show the video to someone outside the team; if they cannot say who it is for within 30 seconds, re-cut.

**Answers ready for in-person judging (10am to 12pm)**

- *Doesn't Bilt already do this?* Neighborhood OS reaches residents near a merchant; we add live walking context, uplift targeting and one combined value.
- *Isn't this creepy?* Merchants never see people or locations; routes stay on the phone; three opt-ins.
- *Won't it spam people?* Value threshold, three nudges a day by default, walk mode, quiet hours.
- *Where does the data come from?* NYC Open Data for places, public Bilt pages for partners, simulated members; in production, Bilt's own data, which never leaves Bilt.

## Open questions

- [ ] What is the app's name?
- [ ] Which nearby restaurants are confirmed Bilt partners? Can Bilt staff share a sample partner list?
- [ ] Which parts of this does Neighborhood OS not do yet?
- [ ] Which incentives do merchants actually use (free items, bonus points, discounts), and who pays for each?
- [ ] Can merchants see anything about individual members today, or only totals?
- [ ] What is the exact Bilt track challenge, and does it change our framing?
- [ ] Is reusing earlier boilerplate code allowed under the event rules?
- [ ] Can the String and Netlify reps give hackathon credits?
- [ ] Which phone numbers will receive Photon texts during the demo, and are those people opted in?
- [ ] What dollar value per point should the app assume, and should it show points or dollars by default?

## Sources

- [eeg/hack tracks](https://hack.nyueeg.org/tracks/) and [rules](https://hack.nyueeg.org/rules/)
- [Bilt Neighborhood](https://www.bilt.com/neighborhood) and [Neighborhood Map announcement](https://newsroom.biltrewards.com/introducing-the-best-way-to-find-your-neighborhood-benefits)
- [Bilt Neighborhood OS launch](https://newsroom.biltrewards.com/introducing-bilt-neighborhood-os)
- [Bilt dining rewards support page](https://support.biltrewards.com/hc/en-us/articles/14356202830989-Neighborhood-Benefits-Dining)
- [Bilt merchant page](https://pages.biltrewards.com/neighborhood-lp)
- [View from the Wing on Neighborhood OS pricing](https://viewfromthewing.com/new-bilt-deals-with-hyatt-marriott-and-sports-team-reveal-bigger-bet-on-rewards-across-your-whole-neighborhood/)
- [PeerPush Bilt dining map](https://peerpush.com/p/bilt-dining-restaurants-map)
- [NerdWallet on merchant category codes](https://www.nerdwallet.com/blog/credit-cards/merchant-category-codes-credit-card-rewards/)
- [CardPointers](https://cardpointers.com/apps/iphone/)
- [NYC Open Data restaurant inspections](https://data.cityofnewyork.us/Health/DOHMH-New-York-City-Restaurant-Inspection-Results/43nn-pn8j)
- [Photon](https://photon.codes/) and [Photon iMessage platform](https://photon.codes/platform/imessage)
- [String](https://usestring.ai)
- [Foursquare Open Source Places](https://docs.foursquare.com/data-products/docs/access-fsq-os-places)
- [Google Maps Platform pricing](https://developers.google.com/maps/billing-and-pricing/pricing)
