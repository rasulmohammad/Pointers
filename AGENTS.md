# Pointers

A project for EEG/HACK, a hackathon at the Bilt office in New York, December 11 to 13, 2026.

## Start of every session

1. Read `RULES.md` and follow it.
2. Read `SCOPE.md`. Build only what it lists.
3. Read your task file in `plans/`.

## Commands

Stack: React with Vite, TypeScript, Netlify Functions. Node 22.

- Setup: `npm install`. Copy `.env.example` to `.env`.
- Run the app: `npm run dev`.
- Build: `npm run build`. Output goes to `dist/`.
- Test: `npm run test`.
- Lint: `npm run lint`.
- Before every push: `npm run check` (lint, types, tests).
- Functions live in `netlify/functions/`. The health check is `/api/health`.

## Hard rules

- Never commit secrets or `.env` files.
- Never present a guess as fact. Prefix it with `Guess:`.

## Writing

Write explanations, technical discussion and docs in ASD-STE100 Simplified Technical English style. Use `/writing:simplified-technical-english` if it is installed. The core rules:

- Short, common words. One name for each thing. Define uncommon terms at first use.
- Active voice and simple tenses. No contractions or semicolons.
- 20 words maximum in an instruction, 25 in a description. One idea in each sentence.
- Put conditions before instructions.

## Docs (read when relevant)

- `RULES.md`: how the team works, who owns what, and when to stop and ask. Read at the start of every session.
- `SCOPE.md`: what is in and out, and the deadlines. Read at the start of every session.
- `plans/PLAN.md`: feature breakdown and owners.
- `plans/<task>.md`: one file for each task. Approved before coding.
- `docs/DESIGN.md`: the agreed product design. It is the source of truth for scope, screens, data model, scoring and timeline. Read before you plan or build a feature.
- `docs/VISION.md`: who it is for and the problem. Read before product decisions.
- `docs/HACKATHON.md`: deadlines, rules, tracks and judging criteria. Read before you plan scope or submit.
- `docs/CREDITS.md`: how to get API credits and keys for Netlify, String, Whop and Bilt. Read before you set up an account.
- `docs/brand.md`: brand and design tokens. Read before UI work.

## Agents

Defined in `.claude/agents/`. Delegate when the task matches an agent's description.
