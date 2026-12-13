# Pointers

A project for EEG/HACK, December 11 to 13, 2026.

Start here: `RULES.md`, then `SCOPE.md`. Agent instructions are in `AGENTS.md`.

## Sign in with Bilt (local only)

Bilt accepts only the return address `http://localhost:45454/callback`. So Bilt sign-in works only on a laptop that runs the app on port 45454.

1. Copy `.env.example` to `.env`. Set `BILT_TOKEN_KEY` (`openssl rand -base64 32`). Set `FAKE_BILT=false` for a real Bilt account.
2. Run `npm run dev:bilt`. It loads `.env` and starts the app and functions on port 45454. Stop anything else on port 45454 first (for example `scripts/bilt-link-spike.ts`). Plain `npm run dev` has no functions, so the Bilt button cannot work there.
3. Open `http://localhost:45454`. Select "Continue with Bilt". Sign in on bilt.com with your phone number and the one-time code.
4. The app saves you in the database and opens the Account page with your Bilt data.

On the deployed site, use "Try the demo account". Its data is fake and marked "Simulated data".

### Saved copy of real Bilt data on the deployed site

1. Sign in with Bilt locally (steps above). Then run `NETLIFY_DB_URL=postgres://postgres:postgres@localhost:<port>/postgres npm run bilt:capture`. It calls every read tool and saves the results. The port of the local database changes on each start.
2. Set `DEMO_VAULT_CODE` and `DEMO_VAULT_SECRET` (8 characters or more each) in `.env` and in the Netlify site settings.
3. Run `NETLIFY_DB_URL=... npm run bilt:vault -- push https://<site>.netlify.app`.
4. On the deployed site, select "Sign in with your code". Type any phone number, then `DEMO_VAULT_CODE`.
5. After the event, run `npm run bilt:vault -- delete https://<site>.netlify.app`. It deletes the copy, the phone and all sessions.

`GET /api/me/context` gives the signed-in member's Bilt data as JSON for an agent.
