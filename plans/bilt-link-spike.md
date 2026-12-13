# Task: Bilt account link spike

Owner: Rasul. Status: draft, not approved. Needs team agreement, because `SCOPE.md` lists real Bilt member data as out of scope.

## Goal

Find out, in a test that runs on one laptop, if a member can link a real Bilt account. Then find out which member data the Bilt MCP gives us. Build no app feature until this test passes.

## Known facts

- Bilt sign-in is a standard OpenID Connect server at `https://www.bilt.com/realms/BILT`. It supports the authorization code flow with PKCE and gives `email` and `profile` scopes.
- The MCP at `https://mcp.bilt.com/mcp` needs a Bearer token. Its scope is `member:account:manage`. Without a token it returns 401, so we do not know its tool list yet.
- The hackathon client ID is `hackathon-connector`. It is a public client (no secret). Its callback uses port 45454 on localhost.
- Access tokens last 15 minutes. Refresh tokens last up to 5 days. The limit is 60 tool calls each minute for each member. Access ends the Monday after the event.

## Unknowns (each step below answers one)

1. Does Bilt accept our own script as the client with callback `http://localhost:45454/callback`? Guess: yes, because Claude Code uses the same setup.
2. Which MCP tools exist, and which fields do they return (points, cards, transactions, visits)?
3. Can a deployed Netlify URL be a callback? Guess: no, unless Bilt staff register it.

## Files allowed

- `scripts/bilt-link-spike.ts` (new). A test script. It is not part of the app.

No change to `lib/contract.ts`, the functions or the apps.

## Steps

1. Script starts a local server on port 45454.
2. Script makes a PKCE code and prints the Bilt sign-in URL.
3. A human opens the URL and signs in with their own Bilt account. The agent never sees the password.
4. Script receives the code on `/callback` and exchanges it for tokens at the token endpoint.
5. Script calls the MCP: `initialize`, then `tools/list`.
6. Script prints tool names, input schemas and the field names of one read-only call. It never prints field values, tokens or personal data.
7. Script keeps tokens in memory only. It writes nothing to disk.

## Success criteria

- Pass: step 5 lists the tools. We know which real data exists.
- Fail at step 4: Bilt refuses our client or callback. Stop. Ask Bilt staff for a web client ID.

## After the spike (separate plans, each approved first)

- Email login and sign-up for our app (hosted service, new dependency and env variable).
- "Link Bilt account" in the member app. Server keeps the refresh token for each user.
- Use real data on the member side only. Merchants still see only totals and never a member's identity.

## Test on your end

`npx tsx scripts/bilt-link-spike.ts`, open the printed URL, sign in, then read the tool list in the terminal.
