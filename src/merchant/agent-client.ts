// Browser side of the AI agent: asks /api/autopilot. Any failure returns an error, and the rules decide.

import type { Situation } from "../../lib/merchant/agent-ai";
import type { AgentMove } from "./autopilot";

const TIMEOUT_MS = 10_000;

export async function aiAgentStatus(): Promise<{ ai: boolean; model: string } | null> {
  try {
    const res = await fetch("/api/autopilot", { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const body = (await res.json()) as { ai?: unknown; model?: unknown };
    return { ai: body.ai === true, model: typeof body.model === "string" ? body.model : "" };
  } catch {
    return null;
  }
}

export async function askAgent(situation: Situation): Promise<{ move: AgentMove } | { error: string }> {
  try {
    const res = await fetch("/api/autopilot", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ situation }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; move?: AgentMove; error?: string } | null;
    if (body?.ok && body.move && typeof body.move === "object") return { move: body.move };
    return { error: body?.error ?? `server answered ${res.status}` };
  } catch (err) {
    return { error: err instanceof Error && err.name === "TimeoutError" ? "no answer in 10 seconds" : "network error" };
  }
}
