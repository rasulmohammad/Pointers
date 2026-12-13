// Records one real Gemini afternoon for the demo backup: src/merchant/agent-recording.ts.
// Play uses it when the server has no AI agent. Needs GEMINI_API_KEY and FAKE_AI=false in .env.
// Run: npx tsx --env-file=.env scripts/record-agent-run.ts

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { aiEnabled, askGemini, GEMINI_MODEL } from "../lib/merchant/agent-ai.ts";
import { situationFor } from "../src/merchant/agent-situation.ts";
import { hourContext, limitsForTraffic, playRange, runAutopilot, type AgentMove, type AiMove } from "../src/merchant/autopilot.ts";
import type { AgentRecording } from "../src/merchant/agent-recording.ts";
import { fakeInventory } from "../src/merchant/live-data.ts";
import { merchantData } from "../src/merchant/session.ts";

if (!aiEnabled()) {
  console.error("Set GEMINI_API_KEY and FAKE_AI=false in .env first.");
  process.exit(1);
}

const data = merchantData();
const limits = limitsForTraffic(data.traffic);
const input = { merchantName: data.merchant.name, traffic: data.traffic, inventory: fakeInventory, limits };
const { from, to } = playRange(data.traffic, limits);
const aiMoves: Record<number, AiMove> = {};
const moves: Record<number, AgentMove> = {};

for (let hour = from; hour <= to; hour++) {
  const ctx = hourContext({ ...input, now: hour, aiMoves });
  if (!ctx || ctx.budgetDone) continue;
  const answer = await askGemini(situationFor(ctx));
  if (!answer.ok) {
    console.warn(`${hour}:00 no move: ${answer.error}`);
    continue;
  }
  moves[hour] = answer.move as AgentMove;
  aiMoves[hour] = { ...(answer.move as AgentMove), by: "recorded-ai" };
  const day = runAutopilot({ ...input, now: hour, aiMoves });
  const line = day.log.filter((l) => l.hour === hour).map((l) => `${l.kind} by ${l.by}: ${l.text}${l.note ? ` (${l.note})` : ""}`);
  console.log(`${hour}:00 ${line.join(" | ") || "(no log line)"}`);
}

if (Object.keys(moves).length === 0) {
  console.error("Gemini gave no moves. Nothing saved.");
  process.exit(1);
}
const recording: AgentRecording = {
  recorded_at: new Date().toISOString(),
  model: GEMINI_MODEL,
  restaurant: data.merchant.name,
  limits,
  moves,
};
const out = fileURLToPath(new URL("../src/merchant/agent-recording.ts", import.meta.url));
writeFileSync(
  out,
  `// One real AI afternoon, saved by scripts/record-agent-run.ts. Do not edit by hand.
// Play uses it when the server has no AI agent (no key or no network), labelled as a recording.

import type { AgentMove, AutopilotLimits } from "./autopilot";

export interface AgentRecording {
  recorded_at: string;
  model: string;
  restaurant: string;
  limits: AutopilotLimits;
  /** The AI agent's move for each hour it was asked. */
  moves: Record<number, AgentMove>;
}

export const agentRecording: AgentRecording | null = ${JSON.stringify(recording, null, 2)};
`,
);
console.log(`Saved ${Object.keys(moves).length} moves for ${data.merchant.name} to src/merchant/agent-recording.ts.`);
