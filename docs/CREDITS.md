# API credits: get them fast

Read this before you write code. Each person does the steps for the services the team uses.
Last checked: 2026-12-12. Credit offers can change. Confirm at the sponsor table if a step fails.

Mark: **Verified** means an official source says it. `Guess:` means nobody has confirmed it.

## Summary

| Service | Credits needed? | Action | Status |
| --- | --- | --- | --- |
| Bilt MCP | No | Sign in with your own Bilt account | Verified (Bilt track guide) |
| Bilt Checkout | No | Use the staging keys from the Bilt track guide | Verified (Bilt track guide) |
| Whop | No for sandbox | Sign up at sandbox.whop.com | Verified (Whop brief) |
| Netlify | Yes, free with coupon | Redeem the coupon from the organizers | Code from organizers. Redeem steps not verified |
| String | Yes | Check your balance, then ask String staff | Credit amount not verified |

## 1. Netlify (3,000 credits for each builder)

Coupon: ask the organizers. Value: 3,000 Netlify credits for each builder. The limit is 200 builders. The first 200 people get it, so do this early.

Steps:

1. Sign up or log in at https://app.netlify.com.
2. Open your team. Go to **Usage & billing**. This page shows your credit balance. Netlify documents this page.
3. `Guess:` Look for a field named "coupon", "promo code" or "add promotion code" on the billing page. Netlify does not document where to enter a coupon.
4. Enter the coupon.
5. Check that the credit balance now shows 3,000 more credits.

If you cannot find the coupon field, ask the Netlify staff at the event. Do not buy credits.

Facts from the Netlify blog post (https://www.netlify.com/blog/introducing-netlify-server/):

- Netlify Server is in Early Access. It needs a credit-based plan.
- A `small` instance (1 GB) uses 3 credits for each hour it runs. So 3,000 credits run one small instance for about 1,000 hours.
- A server stops after 5 minutes without requests.
- Accounts created on or after 2026-12-16 are billed from that date. Older accounts are billed from 2027-01-07.
- The blog post does not mention the coupon. It does not give redeem steps.

Credits belong to a team, not to a person. Use one team for each builder, or move the project to the team that holds the credits.

## 2. String (your account shows $0.00 and "Used up")

What we know:

- A person on the team signed up and saw $0.00 and "Used up" in the sidebar.
- A summary pasted in chat said an educational $20 credit may need manual verification. We did not find an official source for this. Treat it as unconfirmed.
- A third-party site (Toolradar, checked 2026-11-27) says the free plan gives $5 of credit one time, with no card. This is not official. See https://toolradar.com/tools/string.

Steps:

1. Open **Billing** and **Usage** in the String sidebar. Look for a coupon field, a promo balance or a usage history.
2. Check the inbox you used to sign up for a welcome or verification email. Check the spam folder.
3. Hard refresh the page. Log out and log in again.
4. Ask the String staff at the event. Give them the email you signed up with. Ask for a hackathon credit. The String talk is on Saturday at 12:30.
5. If one account has no credit, check whether a teammate has a funded account. Do not share one login. Use a team key if String offers one.

The String track needs String's stealth browser. Ask staff if the browser uses the same credit as the API.

## 3. Whop (no credits for the sandbox)

You do not need credits for the default build. The sandbox moves no real money.

1. Sign up at https://sandbox.whop.com. It is separate from whop.com.
2. Open the sandbox developer dashboard. Go to **Account API Keys** and create a key.
3. Put `WHOP_ENVIRONMENT=sandbox` and `WHOP_API_KEY` in your server `.env`. Never commit this file.
4. Test card: `4242 4242 4242 4242`, any future expiry, any 3-digit CVC.

Whop student credits are listed at https://edu.whop.com/students. The page did not show details when we read it. Ask the Whop staff. Their talk is on Saturday at 16:30.

## 4. Bilt (no credits)

- MCP: use your own Bilt account. It runs on production with real data.
- Setup command: `claude mcp add --transport http --client-id hackathon-connector --callback-port 45454 bilt https://mcp.bilt.com/mcp`. Then run `/mcp`, select `bilt` and sign in.
- Access tokens expire after 15 minutes. Refresh tokens last up to 5 days.
- The limit is 60 tool calls each minute for each member. Do not poll in a tight loop.
- Hackathon MCP access ends on the Monday after the event.
- Checkout: the client ID and secret are in the Bilt track guide PDF. They are staging keys. This file does not repeat them. Keep the secret on the server. Never commit it or put it in a screenshot.

## Rules for all keys

- Never commit `.env` files, API keys or coupon-linked account logins.
- Do not paste keys into screenshots, the demo video or Devpost.
- Give each key a clear name, such as `whop-sandbox-<your name>`. Sandbox and production keys look the same.

## Add what works

When a step works or fails, edit this file. Change the status to **Verified** or add the real steps. Add one line under "Known gotchas" in `RULES.md` if a problem cost you time.

## Sources

- Bilt Hackathon Track Guide (PDF from organizers, 2026-12-11).
- Whop API integration brief for participants (PDF from organizers, 2026-12-12).
- Netlify blog: https://www.netlify.com/blog/introducing-netlify-server/
- Netlify credit packs and balance: https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/buy-credit-packs/
- Toolradar, String: https://toolradar.com/tools/string (third-party)
- `docs/HACKATHON.md` for deadlines and talk times.
