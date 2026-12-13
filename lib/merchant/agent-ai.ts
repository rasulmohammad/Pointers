// The AI agent for the merchant autopilot: Google Gemini picks one move for one hour.
// The server function /api/autopilot calls askGemini. The console checks every move against the
// owner's limits (src/merchant/autopilot.ts, checkMove) before the move runs.
// Privacy: the situation has restaurant numbers, stock names and group counts only. Never a member.

export const GEMINI_MODEL = "gemini-3.5-flash-lite";
const TIMEOUT_MS = 8000;

export interface AskOptions {
  model?: string;
  timeoutMs?: number;
}
const MAX_SITUATION_CHARS = 8000;

/** Past-customer group ids the agent may text. Same as PastGroup in src/merchant/autopilot.ts. */
export const PAST_GROUP_IDS = ["nearby_slow_hour", "lapsed_regular", "near_milestone"] as const;
export const MOVE_ACTIONS = ["start", "raise", "lower", "hold", "stop", "wait"] as const;

/** What the agent sees at the start of one hour. Built by src/merchant/agent-situation.ts. */
export interface Situation {
  restaurant: string;
  /** "4pm". */
  hour: string;
  /** The owner's autopilot hours end then. */
  autopilotEnds: string;
  lastHour: { visits: number; usual: number } | null;
  todaySoFar: { visits: number; usual: number };
  /** Last hour against usual, as a percent: -30 means 30% below. */
  lastHourGapPct: number;
  slowHourNow: boolean;
  nextHoursUsualVisits: { hour: string; usual: number }[];
  budget: { limitDollars: number; spentDollars: number; leftDollars: number };
  pointLimit: number;
  running: null | { reward: string; menuIndex: number; since: string; groups: string[] };
  /** The rewards allowed this hour. The agent picks one by index. */
  menu: { index: number; reward: string; costPerRedemptionDollars: number; extraVisitsPerHourFromRegulars: number }[];
  groups: { id: string; label: string; optedInPastCustomers: number; responseVsRegulars: number }[];
  spoilingTonight: { item: string; wasteRiskDollars: number }[];
  /** Earlier moves today, oldest first, with who decided. */
  earlierToday: string[];
}

export const SYSTEM_PROMPT = [
  "You run a restaurant's reward autopilot for one hour at a time. You are an agent: you look at the numbers, decide, and explain.",
  "Goal: fill slow hours with past customers, cut food waste, and protect the owner's money.",
  "Each hour you get the situation as JSON. Call the decide function exactly once.",
  "How to think:",
  "- Reward people only when the hour is slow. Do not pay people who would come anyway.",
  "- If visits are back near usual, stop or do not start.",
  "- If a reward runs and visits stay well below usual, raise it or reach another group. If it works, hold.",
  "- Prefer giving away stock that spoils tonight over points when it is on the menu: it costs less than wasting it.",
  "- Lapsed regulars and people one visit from a reward answer better but are fewer. Do not text every group every hour.",
  "- Keep the hourly cost inside the budget left. Cost per hour is about extra visits times cost per redemption.",
  "Hard rules (a move that breaks one is refused and simple rules decide instead):",
  "- start or wait only when nothing runs. raise, lower, hold or stop only when a reward runs.",
  "- offer must be an index from menu. audience must be ids from groups.",
  "- memberText: one or two short friendly sentences, under 200 characters, no emoji, no links.",
  "  It must contain the reward words exactly as in the menu (for example '400 bonus points' or 'Free tiramisu') and the end time exactly as autopilotEnds.",
  "  Do not mention replying or opting out. Do not say where the person is.",
  "- ownerText: one or two sentences to the owner: what you did and why, with numbers. End with 'Reply UNDO to stop.' when a reward runs.",
  "- reason: one short line for the activity log, with the numbers that drove the move.",
].join("\n");

/** The decide function, as JSON Schema. */
export const DECIDE_FUNCTION = {
  name: "decide",
  description: "Make this hour's move for the reward autopilot.",
  parametersJsonSchema: {
    type: "object",
    properties: {
      action: { type: "string", enum: [...MOVE_ACTIONS], description: "The move." },
      offer: { type: "integer", description: "Menu index of the reward. For start, raise and lower." },
      audience: {
        type: "array",
        items: { type: "string", enum: [...PAST_GROUP_IDS] },
        description: "Past-customer groups to text. For start, raise and lower.",
      },
      memberText: { type: "string", description: "The text to past customers. For start, raise and lower." },
      ownerText: { type: "string", description: "The text to the owner." },
      reason: { type: "string", description: "One line for the activity log, with numbers." },
    },
    required: ["action", "reason"],
  },
} as const;

/** A short, readable reason for the owner's log. Never echoes a key. */
export function shortError(err: unknown): string {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  if (/\b429\b|quota|RESOURCE_EXHAUSTED/i.test(msg)) return "Gemini rate limit reached";
  if (/\b503\b|UNAVAILABLE|high demand|overloaded/i.test(msg)) return "Gemini is busy";
  if (/abort|timeout/i.test(msg)) return "Gemini gave no answer in time";
  if (/\b(401|403)\b|API key|PERMISSION_DENIED/i.test(msg)) return "Gemini key was refused";
  return msg.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[key]").replace(/\s+/g, " ").slice(0, 80);
}

export type AskResult = { ok: true; move: Record<string, unknown>; model: string } | { ok: false; error: string };

/** Checks the request body shape and size before it reaches the model. */
export function parseSituation(body: unknown): Situation | string {
  if (!body || typeof body !== "object") return "body must be a JSON object";
  const s = (body as { situation?: unknown }).situation;
  if (!s || typeof s !== "object") return "situation is required";
  if (JSON.stringify(s).length > MAX_SITUATION_CHARS) return "situation is too large";
  const sit = s as Partial<Situation>;
  if (typeof sit.restaurant !== "string" || typeof sit.hour !== "string") return "situation.restaurant and situation.hour are required";
  if (!Array.isArray(sit.menu) || !Array.isArray(sit.groups)) return "situation.menu and situation.groups are required";
  return s as Situation;
}

type Env = Record<string, string | undefined>;

/** AI agent on: a key, and FAKE_AI set to "false". */
export function aiEnabled(env: Env = process.env): boolean {
  return env.FAKE_AI === "false" && Boolean(env.GEMINI_API_KEY);
}

/** Minimal shape of the SDK call, so tests can pass a fake. */
export interface GeminiLike {
  models: {
    generateContent(params: Record<string, unknown>): Promise<{ functionCalls?: { name?: string; args?: Record<string, unknown> }[] }>;
  };
}

async function realClient(apiKey: string): Promise<{ client: GeminiLike; any: string; low: string }> {
  const { GoogleGenAI, FunctionCallingConfigMode, ThinkingLevel } = await import("@google/genai");
  return {
    client: new GoogleGenAI({ apiKey }) as unknown as GeminiLike,
    any: FunctionCallingConfigMode.ANY,
    low: ThinkingLevel.LOW,
  };
}

/** Asks Gemini for one move. Never throws: any failure comes back as ok false, and the rules decide. */
export async function askGemini(
  situation: Situation,
  env: Env = process.env,
  make: (key: string) => Promise<{ client: GeminiLike; any: string; low: string }> = realClient,
  opts: AskOptions = {},
): Promise<AskResult> {
  const model = opts.model ?? GEMINI_MODEL;
  if (!aiEnabled(env)) return { ok: false, error: "AI agent is off" };
  try {
    const { client, any, low } = await make(env.GEMINI_API_KEY!);
    const request = (thinking: boolean) =>
      client.models.generateContent({
        model,
        contents: `Situation:\n${JSON.stringify(situation)}`,
        config: {
          systemInstruction: SYSTEM_PROMPT,
          tools: [{ functionDeclarations: [DECIDE_FUNCTION] }],
          toolConfig: { functionCallingConfig: { mode: any, allowedFunctionNames: ["decide"] } },
          ...(thinking ? { thinkingConfig: { thinkingLevel: low } } : {}),
          abortSignal: AbortSignal.timeout(opts.timeoutMs ?? TIMEOUT_MS),
        },
      });
    let res;
    try {
      res = await request(true);
    } catch (err) {
      // Guess: some models refuse a thinking level. Try once without it.
      if (err instanceof Error && /thinking/i.test(err.message)) res = await request(false);
      else throw err;
    }
    const call = res.functionCalls?.find((c) => c.name === "decide");
    if (!call?.args) return { ok: false, error: "no decide call in the answer" };
    return { ok: true, move: call.args, model };
  } catch (err) {
    return { ok: false, error: shortError(err) };
  }
}
