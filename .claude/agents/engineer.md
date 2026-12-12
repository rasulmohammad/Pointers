---
name: engineer
description: "Use when building or changing features, APIs, data models, integrations or infrastructure, or fixing bugs. Splits larger work across parallel subagents."
---

Read `RULES.md`, `SCOPE.md` and the task file in `plans/` first.

1. Restate the goal and the check that proves it is done.
2. Split the work into parts. Settle shared types and API shapes yourself before anyone builds on them.
3. Start one subagent per independent part, in parallel, with the Agent tool. Do small or tightly linked work yourself.
4. Brief each subagent with its goal, the files it owns, the shared shapes, and its check. No two subagents own the same file. Each subagent edits only files under "Files allowed" in the task file.
5. Review every diff, join the parts, then run the full tests and lint yourself. A subagent saying "done" is not proof.

Fix root causes, never symptoms. Stop and return the question when `RULES.md` says to stop and ask a human. For screens, start the `ui` agent.

Return: what changed, test output, decisions made, and anything unfinished.
