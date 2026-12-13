# Task: agentic autopilot for the merchant console

Owner: Diana. Status: approved by Diana in chat on Sun Dec 13, 2 a.m. (Gemini, @google/genai, GEMINI_API_KEY, /api/autopilot). Written by Claude, Dec 13.

## Goal

Today the autopilot is fixed rules. This task gives it a real AI decision maker (Google Gemini), and keeps the simulation so the demo still shows a whole afternoon in about 30 seconds.

Gemini decides. The current rules check. The simulation shows what happens.

## How it works

Each simulated hour:

1. **Looks.** The console builds the situation:
   - the hour, visits so far and usual visits (real Google busy times)
   - stock that spoils tonight
   - the budget left, the active reward, and what happened after earlier moves today
   - the past-customer groups and their counts
2. **Decides.** A new function `POST /api/autopilot` sends the situation to Gemini (`gemini-3.5-flash-lite`, fast and on the free tier). Gemini must answer with one function call, `decide`. It picks:
   - an action: `start`, `raise`, `lower`, `hold`, `stop` or `wait`
   - a reward: points or one free item from the stock list
   - an audience: one or more past-customer groups
   - a text to members, a text to the owner, and a one-line reason
3. **Checks (guardrail).** The current rule code checks the move:
   - not over the budget, the point maximum or the hours
   - only items on the stock list
   - only past-customer groups that opted in
   - text length and wording rules
   If the move fails a check, or the model is slow (over 6 s) or fails, the rules decide. The log says which one decided.
4. **Acts and shows.** The simulation applies the move (extra visits, spend, texts), as today.
5. **Learns.** The next hour's situation includes what each earlier move did. Gemini can see "400 points brought visits back" and adjust.

The owner stays in charge: the limits, UNDO and the off switch work as today.

## Keeping it demoable

- **Decider switch on the Autopilot card:** "AI agent" or "Rules". The default is AI agent when the server has a key, else Rules.
- **Each log line shows who decided**: "AI agent" with its reason, or "Rules" (with "fallback" when the AI move was refused or failed).
- **Play the afternoon waits for each decision**, so the replay never skips an hour.
- **Recorded AI run.** `scripts/record-agent-run.ts` runs one real AI afternoon and saves it to `src/merchant/agent-recording.ts`. With no key or no network, Play uses the recording, labelled "Recorded AI run, Dec 13". The demo cannot break on Wi-Fi.
- **Same answer on replay.** Decisions are cached by restaurant, hour and situation, so dragging the clock back and forth does not call the model again.

## Out of scope

- Real Photon texts from the autopilot (separate task: past customers and Photon).
- Changes to Bek's member nudge decision code.
- Learning across days beyond today's log.

## Files allowed

- `plans/merchant-agent.md`
- `netlify/functions/autopilot.ts` (new)
- `lib/merchant/agent-ai.ts` (new: prompt, decide function, Gemini call)
- `src/merchant/agent-situation.ts`, `agent-client.ts`, `agent-ai.test.ts` (new: what the agent sees, the browser call, tests)
- `.env.example` (one empty line: `GEMINI_API_KEY=`)
- `src/merchant/autopilot.ts`, `autopilot.test.ts`, `autopilot.stress.test.ts`
- `src/merchant/AutopilotPanel.tsx`, `LiveScreen.tsx`, `merchant.css`
- `src/merchant/agent-recording.ts` (new, generated)
- `scripts/record-agent-run.ts` (new)
- `netlify/tests/autopilot.test.ts` (new)
- `package.json`, `package-lock.json` (one dependency, see below)

## Needs approval (RULES.md: stop and ask)

1. **New dependency `@google/genai`.** Google's official Gemini SDK, for the model call and function calling. The docs now use its Interactions API (`client.interactions.create`). Check the exact function-calling fields against the installed types before coding.
2. **New function `POST /api/autopilot`.** The browser cannot hold the key, so the model call runs on the server. Its request and response types stay in `lib/merchant/agent-ai.ts`, not in `lib/contract.ts`. If Rasul wants them in the contract, that needs a PR to him.
3. **New env variable `GEMINI_API_KEY`.** A free key from Google AI Studio (MLH student offer). Diana puts it in `.env` herself, and in Netlify for the deploy. Add an empty line to `.env.example`. The AI agent is on when the key exists and `FAKE_AI` is `false`.
4. **Free-tier data use.** Google's free tier says content is "used to improve our products". The agent sends only restaurant numbers, stock names and group counts: no member names, phones or locations. That is fine for simulated demo data. Use the paid tier before any real merchant data.

## Cost and speed

- About 7 model calls for each Play run. Free on the AI Studio free tier. *Guess:* 1 to 3 s each on Flash. The free tier has rate limits, so Play waits and falls back to the rules if a call is refused.
- Play is slower with live AI: about 20 to 30 s for the afternoon, not 15 s. The recording plays at the old speed.

## Done when

- With a key: Play runs a live AI afternoon, and each log line shows the AI's reason.
- Without a key: Play runs the recorded AI afternoon. With the Rules switch, it runs as today.
- 3000 random days: the guardrail never lets a move break a limit, whatever the model returns. This includes garbage, empty and hostile answers.
- `npm run check` passes. Browser check on localhost.

## Test on your end

1. Put `GEMINI_API_KEY` in `.env` and set `FAKE_AI=false`. Run `netlify dev --port 45454`.
2. Pick "I run a restaurant", then Continue. On the Autopilot card, pick "AI agent", then press "Play the afternoon".
3. Read the reasons in the activity log. Press UNDO and check the agent stops.
4. Remove the key and restart. Play shows "Recorded AI run".

## Progress (Dec 13, about 3 a.m.)

- Built: guardrail (`checkMove`), rules as fallback, `/api/autopilot`, decider switch, reasons in the log, texts to past-customer groups, recording script.
- Budget stop is final for the day, for the AI agent and the rules.
- Tests: 559 pass, with 3000 random days of hostile AI answers.
- Live run done (Dec 13, about 3:30 a.m.): `gemini-3.5-flash-lite` answers in about 2 s. `gemini-3.8-flash` and `gemini-3.6-flash` timed out or gave 503 (high demand), so the model is flash-lite.
- Recording saved: 6 Gemini moves for Cookshop in `src/merchant/agent-recording.ts`. The guardrail accepted all 6.
- Member texts must name the restaurant, or the template text is used.
- No Gemini call after a budget stop.
- Gotcha: `netlify dev` proxies to port 5173 by default. When the main folder also runs Vite there, the second folder must pass `--target-port 5175 --command "npx vite --port 5175 --strictPort"`.
