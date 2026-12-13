# RULES

## Where things are
- Scope (what's in and out): SCOPE.md
- Feature breakdown and owners: plans/PLAN.md
- Task files (one per feature, approved before coding): plans/<task>.md
- Shared types (the contract): lib/contract.ts
- Fakes: lib/fakes/*, turned on with FAKE_<PART>=true in .env

## Ownership
- <folders>: <person A>
- <folders>: <person B>
- <folders>: <person C>
- <folders>: <person D>
- lib/contract.ts: Rasul (changes announced to everyone)

## Decisions
- Any human on the team can approve a task file or answer an agent's question.
- For a file someone owns, the owner decides.

## One session = one task
- Start from an approved plans/<task>.md. End with one PR or one direct push.
- If context runs low: write progress under "## Progress" in the task file,
  then a new session continues from it.

## Coordination
- Tasks live in GitHub Issues. Read them with `gh issue list`.
- Check file requests at the start of each task: `gh issue list --label file-request`.
- Only edit files listed under "Files allowed" in your task file.
  This also applies to every subagent you start.
- Need someone else's file? Stop and write a request (file, change, reason).
  Your human sends it to the owner. The owner makes the change or approves it.

## Before every push
- `git pull --rebase`, then `npm run check` (lint, types, tests, under 1 minute).
- PR required for: contract or schema changes, other owners' files.
- Turning off a fake on the must-have path: direct push, but tell the team first.
- Direct push to main allowed for everything else.
- Always write "Test on your end": in the PR, or in the task file for direct pushes.

## Stop and ask a human when
- You need a file outside your allowed list.
- The same test fails 3 times.
- You want to change the contract, add a dependency, or add an env variable.
- An approach looks too big for the time left: more than about 25% of the
  remaining hours, or rebuilding something a service or library already does
  (agent frameworks, model training, custom auth, real-time sync from scratch).
  State the size estimate and a smaller alternative.
- The work is not listed under "Must have" or "Nice to have" in SCOPE.md.
- It is after the feature freeze in SCOPE.md and the work is not a must-have.

## Known gotchas (add one after every problem)
- Put no other files in `netlify/functions/`. Netlify treats every file there as a function, and a name with a period (like `health.test.ts`) fails the deploy. Tests go in `netlify/tests/`.
- Netlify Database applies `netlify/database/migrations/*.sql` on every deploy. Never edit a migration after a deploy applied it. Add a new one.
- `netlify dev` writes bundled code to `.netlify/`. ESLint ignores that folder.
- The database driver wraps Postgres errors. The Postgres error code is on `err.cause.code`.
- In a git worktree, `netlify dev` and `netlify db` look in the home folder, not the project. Run `netlify dev --port 45454 --functions netlify/functions`, load `.env` into the shell first (`set -a; . ./.env; set +a`), and apply migrations to the local database by hand if `netlify db migrations apply` cannot find them.
