# Task: event, suggestions, results, Photon texts and simulated data

Owner: Bek. Status: approved by Bek in chat on Sat Dec 12 (he asked Claude to build his part). Written by Claude.

## Goal

The backend that predicts and decides, as typed in `lib/contract.ts`:

- `POST /api/event`: decide a nudge, save the offer, send a Photon text.
- `GET /api/suggestions?merchant`: customer groups with reason, cost and return.
- `GET /api/results?merchant`: offers sent, redeemed, spend and cost for each rule and day.
- `POST /api/photon/webhook`: Photon calls this when a member texts back. YES and STOP.
- 200 simulated members, 6 months of visits and a short offer history in the database.

## Files allowed

- `lib/brain/*` (new folder, all of it, including `simulate.ts`)
- `netlify/functions/event.ts`
- `netlify/functions/suggestions.ts`
- `netlify/functions/results.ts`
- `netlify/functions/photon-webhook.ts`
- `netlify/tests/event.test.ts`, `suggestions.test.ts`, `results.test.ts`, `photon-webhook.test.ts`
- `scripts/make-simulated-migration.ts`, `scripts/photon-test-text.ts`, `scripts/photon-register-webhook.ts`
- `netlify/database/migrations/0005_seed_simulated.sql` (generated; needs a PR, Rasul owns the schema)
- `package.json`, `package-lock.json` (add `spectrum-ts`, see "Needs approval")
- `.env.example` (one new variable, see "Needs approval")

## Rules in the code (from docs/DESIGN.md)

- The phone sends `member_id`, `place_id`, `kind` and `value_cents`. Never a position.
- Merchant responses hold groups and totals. Never a member ID, name or phone.
- A group with fewer than 5 members is not shown.
- Groups come from behavior only: visits, timing and distance. Never protected traits.
- A nudge needs: value over the threshold, outside quiet hours, under 3 nudges in 24 hours for the member, an active rule in its hours, the member in the rule group, no repeat of the same rule within 7 days, and the rule daily limit not used up.
- A text goes out only if `opted_in_texts` is true and the member has a phone. STOP sets `opted_in_texts` to false. Only START turns it on again.
- Every text ends with "Reply YES for directions, STOP to opt out."
- A failed text does not lose the offer. It falls back to `in_app`.
- With `FAKE_PHOTON` not set to `false`, no real text is sent. With `FAKE_AI` not set to `false`, wording comes from templates.

## Needs approval (RULES.md: stop and ask)

1. New dependency `spectrum-ts`. Photon has no HTTP send endpoint. The SDK is the only way to send. Source: photon.codes/docs/webhooks/quickstart ("There is no public HTTP send-a-message endpoint"). **Approved by Rasul on Sat Dec 12.** Installed as `spectrum-ts@^12.18.0`.
2. New env variable `PHOTON_WEBHOOK_SECRET`. Photon returns a signing secret once, when the webhook is registered. The webhook checks every delivery with it. **Approved by Rasul on Sat Dec 12.** Checked against photon.codes/docs/webhooks/verifying-signatures: same headers, `v0=` plus lowercase hex HMAC-SHA256 of `v0:{timestamp}:{rawBody}`, 5 minute tolerance. The docs name the secret `signingSecret`. Their sample code uses `SPECTRUM_SIGNING_SECRET`, but no variable name is required.
3. New migration `0005_seed_simulated.sql`. Rasul owns `netlify/database/`. **Accepted by Rasul as schema owner. No change.**

## Gaps in the contract (for Rasul)

- No endpoint saves a member, a phone number or the text opt-in. The setup screen needs one, for example `POST /members`. Until then the demo phone number must be put in the database by hand.
- `EventRequest` has no spend amount for `visited`. The server estimates spend from the merchant average check.
- Fixed Sat Dec 12: `GET /api/results` hides a rule and day sent to fewer than 5 members. No contract change.

## Photon facts (checked in the Photon docs on Dec 12)

- Project ID not starting with `pho_prj_` means Photon Stable 1.0 and `spectrum-ts`.
- Send: `imessage(app).user(phone)`, then `space.create(user)`, then `space.send(text)`.
- Limits: 50 new conversations per line per day. 5,000 messages per day per server.
- Error `Target not allowed for this project line`: the project only allows some numbers. Ask Photon support to allow the demo numbers.
- Webhook headers: `X-Spectrum-Event`, `X-Spectrum-Timestamp`, `X-Spectrum-Signature` (`v0=` plus HMAC-SHA256 of `v0:{timestamp}:{rawBody}`).
- Reply from the webhook handler only through the SDK.

## Steps

1. Pure logic in `lib/brain`: groups, suggestions, decision, wording, replies. With tests.
2. A repository with an in-memory version for tests and a SQL version for the database.
3. The four functions and their tests.
4. The simulated data generator and its migration.
5. A script that sends one Photon test text.

## Done when

- `npm run check` passes.
- The SQL was run against a scratch Postgres with migrations 0001 to 0003.

## Test on your end

- `npm run photon:test -- +1YOURNUMBER` with the Photon keys in `.env` and `FAKE_PHOTON=false`.
- `curl -X POST $SITE/api/event -d '{"member_id":"sim-001","place_id":"<id>","kind":"near_partner","value_cents":500}'`
- `curl "$SITE/api/suggestions?merchant=<id>"`

## Progress

- Done: lib/brain (logic, repo, handlers, runtime), four functions, tests, simulated data, Photon scripts.
- Checked: `npm run check` and `npm run build`. SQL run against a scratch Postgres 16 with migrations 0001 to 0003.
- Sat Dec 12: `spectrum-ts` installed and wired in `lib/brain/runtime.ts`. The SDK opens a space with `imessage(app).space.create(user)`, not `space(user)`. The type check found this.
- Not checked: a real Photon text, the Photon webhook from Photon, AI Gateway. These need the keys and the deploy.
- FAKE_PLACES (default true) makes event, suggestions and results return fake data in the contract shape. Set it to false to use the database.
