import type { ErrorResponse } from "../../lib/contract";
import { aiEnabled, askGemini, GEMINI_MODEL, parseSituation } from "../../lib/merchant/agent-ai";

// GET  /api/autopilot: is the AI agent on? { ai: boolean, model }
// POST /api/autopilot: { situation } -> { ok: true, move, model } or { ok: false, error }
// The console checks every move against the owner's limits before it runs.
// The situation has restaurant numbers and group counts only. No member data comes in or goes out.
export default async (req: Request): Promise<Response> => {
  if (req.method === "GET") return Response.json({ ai: aiEnabled(), model: GEMINI_MODEL });
  if (req.method !== "POST") return Response.json({ error: "use GET or POST" } satisfies ErrorResponse, { status: 405 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "body must be JSON" } satisfies ErrorResponse, { status: 400 });
  }
  const situation = parseSituation(body);
  if (typeof situation === "string") return Response.json({ error: situation } satisfies ErrorResponse, { status: 400 });

  const result = await askGemini(situation);
  if (!result.ok) console.warn("autopilot: AI agent gave no move:", result.error);
  // 200 either way: a missing move is normal, and the console uses the rules.
  return Response.json(result);
};

export const config = { path: "/api/autopilot" };
