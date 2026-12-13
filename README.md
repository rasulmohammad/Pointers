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

`GET /api/me/context` gives the signed-in member's Bilt data as JSON for an agent.
