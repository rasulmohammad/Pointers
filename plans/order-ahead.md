# Plan: verify Photon texts, then add "Order ahead" with Bilt Checkout

## Context
A member near a Bilt partner gets a text. The member replies `Y`. We want the reply to link to our own order page, take payment with Bilt Checkout (staging, no real money), and record the member as a past customer. You want proof that the Photon text flow works before any new code.

**Time:** about 2:35 a.m. New York. Code stops at 4:00 a.m. Devpost closes at 8:00 a.m.

## What research found
- The text-only partner flow is merged and live (PRs #44 and #46). `FAKE_PLACES=false`, `FAKE_PHOTON=false`. `NUDGE_MODE` is not set, so it is `test`: 1 text per 20 s, no quiet hours.
- Partner hours are empty in the database, so partners count as open. A test works tonight.
- **Bug:** after 2 minutes within 25 m, the app records a visit and marks the offer used. `Y` then answers "No open offer right now" (`lib/brain/handlers.ts`, `handleInboundText`). Unit 1 fixes this.
- Bilt staging accepted a session with our own line item (tested about 1:50 a.m.). Payment page and payment are not tested.
- No preference leaderboard is pushed yet. `origin/diana/bilt-live` has `tasteFromReservations` and is not merged.
- 10 of the 11 partners are within 400 m (straight line) of each other. La Devozione is up to 567 m from the others. We keep all 11, as you said to assume they are all near.

## Gate 0: Photon end to end (no code, finish by 2:55)
No new work starts until all checks pass.

1. On your phone, open https://pointerss.netlify.app, sign in, allow location, save your number, turn texts on.
2. Your number must be a user on the Photon project. If no text arrives, check this first.
3. I write this file to the scratchpad. You import it under **Demo mode** and press replay (1x). You do not need to walk. It stands at St. Tropez for 61 seconds.
```json
{"version":1,"points":[
 {"lat":40.736992,"lng":-74.00376,"accuracy":5,"timestamp":1800000000000},
 {"lat":40.736992,"lng":-74.00376,"accuracy":5,"timestamp":1800000061000}]}
```

| Check | Pass | If it fails |
|---|---|---|
| Demo mode panel | `nudged` | The panel shows the reason |
| Phone | One text: "Near you: St. Tropez... 4x" | Photon user list, then Netlify `event` logs |
| Reply `Y` | Text with address and walking link | Webhook registration, then `photon-webhook` logs |
| Reply `STOP`, then `START` | A confirmation for each | Webhook logs |

If Gate 0 still fails at 3:15, we fix only Photon and drop checkout.

## Work units (after Gate 0 passes)
Before launch, I commit `plans/order-ahead.md` (this plan) and add the feature to `SCOPE.md`, as `RULES.md` requires.

Three units, not the usual five or more. A smaller split would make units wait on each other.

### Unit 1: `Y` reply sends the order link
Files: `lib/brain/handlers.ts`, `lib/brain/replies.ts`, `lib/brain/handlers.test.ts`
- Answer `Y` with directions even when the latest text offer is already marked used.
- If `ORDER_AHEAD=true` and `URL` (set by Netlify) exists, add `Order ahead: <URL>/order?offer=<offer id>`. Offer ids are random UUIDs, so the link is hard to guess and needs no sign-in.

### Unit 2: order API
Files: `netlify/functions/order.ts`, `lib/checkout/` (new: menu, Bilt client, handlers), `netlify/tests/order-functions.test.ts`, `lib/brain/repo.ts`, `lib/brain/repo-sql.ts`, `.env.example`
- Add `getOffer(id)` to the repo (returns the offer with its rule).
- Invented sample menu for the 11 partners, 3 to 4 items each. The server owns the prices.
- Contract at `/api/order`:
  - `GET ?offer=ID` returns `{placeName, address, items:[{id,name,priceCents}]}`, or 404. An offer older than 24 hours is 404.
  - `POST {action:"pay", offer, items:[{id,quantity}]}` returns `{payUrl}`.
  - `POST {action:"confirm", offer, sessionId}` returns `{paid:boolean}`.
- `pay`: get a token at `https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token` (client credentials). POST `https://staging.partnerapi.biltrewards.com/partner/checkout/v1/checkout-sessions` with an `Idempotency-Key` header and body `{integratorCustomerId: member id, orderId: "<offer id>_<random>", lineItems:[{integratorSkuId,title,lineItemType:"PRODUCT",quantity,unitPriceCents,amountCents,currency:"USD"}], redirectOverrides:{paymentSuccess:"<URL>/order?offer=ID&paid=1", sessionCancel:"<URL>/order?offer=ID"}}`. Return `https://staging.biltrewards.com/checkout/<data.sessionId>#launchCode=<data.launchCode>`. Never log the launch code or the secret.
- `confirm`: GET `.../checkout-sessions/<sessionId>`. Require `status === "COMPLETED"` and `orderId` that starts with `<offer id>_`. Then insert visit `v-bilt-<sessionId>` with `amounts.subtotalCents` (skip if it exists) and mark the offer used.
- Env: `BILT_CHECKOUT_CLIENT_ID`, `BILT_CHECKOUT_CLIENT_SECRET`. No new package, no migration.

### Unit 3: order page
Files: `src/order/` (new), `src/App.tsx`, `netlify.toml`
- `/order` works with no sign-in. Add the redirect in `netlify.toml`.
- Show the place, a "Sample menu" label, quantity buttons, total, "Pay with Bilt (test)".
- On return (`paid=1` and `sessionId` in the URL), call `confirm` and show the result.
- Phone layout first. Reuse `src/ui/components.tsx`, `src/ui/states.tsx`, `src/styles/tokens.css`, `docs/brand.md`. Uses only the contract above.

### Later, only if Diana's list is ready by 3:00: preference picker
Files: `src/member/nudges.ts`, `useNudges.ts`, `nudges.test.ts`
- Diana supplies an ordered list of place ids, best first, ranked **without distance**.
- Trigger stays: within 60 m of any partner for 1 minute. The text is about the top partner in the list. With no list, the closest partner wins.
- This replaces your earlier "closest wins" rule once the list exists.
- I do this one myself. It is not one of the parallel agents.

## Checks
- Each worker: tests first, then `npm run check`, then `npm run build` for unit 3.
- Workers get no keys and cannot send texts, so they use fakes. The real end-to-end test is mine and yours, after merge.

**After merge (by 4:00):** approving this plan lets me merge the passing PRs (each merge deploys the live site), set `BILT_CHECKOUT_CLIENT_ID` and `BILT_CHECKOUT_CLIENT_SECRET` in Netlify from the track guide, set `ORDER_AHEAD=true`, and redeploy. Then: repeat Gate 0, open the link from the `Y` reply, pay with test card `4111 1111 1111 1111`, `03/30`, `737`, and check that the page says paid and one `v-bilt-` visit exists.

If payment is not working at 3:50, set `ORDER_AHEAD=false`. The text flow stays as it is today.

## Worker instructions (shared template)
Each agent runs with `isolation: "worktree"` and `run_in_background: true`. Each prompt has: the goal (Context above), its unit copied word for word, and this:

> Start with `git fetch && git switch -c <branch> origin/main && npm install`. Read `RULES.md` and `plans/order-ahead.md`. Edit only your unit's files. Write tests before code. Do not add packages. Never put a secret in code, tests or logs. No live requests to Bilt, Photon or the production site: use injected fakes. End-to-end testing is done by the coordinator after merge.
>
> After you finish implementing the change:
> 1. **Code review** — Invoke the `Skill` tool with `skill: "code-review"` to find correctness bugs (it reports findings; it does not edit code). Fix any findings it surfaces before continuing.
> 2. **Run unit tests** — Run `npm run check`. If tests fail, fix them.
> 3. **Test end-to-end** — Skip. The coordinator does it after merge.
> 4. **Commit and push** — Commit all changes with a clear message, push the branch, and create a PR with `gh pr create`. Use a descriptive title and add "Test on your end". If `gh` is not available or the push fails, note it in your final message.
> 5. **Report** — End with a single line: `PR: <url>` so the coordinator can track it. If no PR was created, end with `PR: none — <reason>`.
