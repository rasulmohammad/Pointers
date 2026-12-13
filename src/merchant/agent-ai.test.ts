// The AI agent: the guardrail, hostile answers, and the Gemini call with a fake client.

import { describe, expect, it } from "vitest";
import { askGemini, DECIDE_FUNCTION, GEMINI_MODEL, parseSituation, SYSTEM_PROMPT, type GeminiLike } from "../../lib/merchant/agent-ai";
import { situationFor } from "./agent-situation";
import { checkMove, DEFAULT_LIMITS, hourContext, recipientsFor, runAutopilot, type AiMove, type AutopilotInput } from "./autopilot";
import { fakeMerchantData } from "./data";
import { fakeInventory, seeded } from "./live-data";

const base: AutopilotInput = { merchantName: "Ruby's Kitchen", traffic: fakeMerchantData.traffic, inventory: fakeInventory, limits: DEFAULT_LIMITS, now: 14 };
const ctx14 = hourContext(base)!;
const good = (over: Partial<AiMove> = {}): AiMove => ({
  by: "ai",
  action: "start",
  offer: 0,
  audience: ["lapsed_regular"],
  memberText: "Ruby's Kitchen misses you: 200 bonus points on your visit until 6pm.",
  ownerText: "Slow at 2pm. I offered 200 bonus points to lapsed regulars. Reply UNDO to stop.",
  reason: "2pm is 40% below usual.",
  ...over,
});

describe("guardrail", () => {
  it("accepts a good AI move and keeps its texts", () => {
    const r = checkMove(good(), ctx14);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.move.memberText).toContain("200 bonus points");
  });

  it("refuses moves that break the state or the limits", () => {
    const bad: unknown[] = [
      null,
      "start",
      42,
      { action: "launch" },
      good({ offer: 99 }),
      good({ offer: -1 }),
      good({ offer: 1.5 }),
      good({ audience: [] }),
      good({ audience: ["new_neighbor"] as never }),
      good({ audience: ["lapsed_regular", "everyone"] as never }),
      good({ action: "raise" }),
      good({ action: "hold" }),
      good({ action: "stop" }),
    ];
    for (const m of bad) expect(checkMove(m, ctx14).ok, JSON.stringify(m)).toBe(false);
    const broke = { ...ctx14, leftCents: 0 };
    expect(checkMove(good(), broke).ok).toBe(false);
    expect(checkMove(good(), { ...ctx14, inHours: false }).ok).toBe(false);
  });

  it("swaps bad wording for the template, but keeps the move", () => {
    for (const memberText of [
      "Click https://evil.example now",
      "Free food 🍔 until 6pm, 200 bonus points",
      "Come in now!",
      "200 bonus points until 6pm. Reply STOP to opt out",
      "x".repeat(400),
      "Enjoy 200 bonus points on us today until 6pm.",
    ]) {
      const r = checkMove(good({ memberText }), ctx14);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.move.memberText).toBeUndefined();
    }
  });

  it("runs a good AI move, texts only the chosen past customers, and says who decided", () => {
    const day = runAutopilot({ ...base, now: 15, aiMoves: { 14: good() } });
    const start = day.log.find((l) => l.kind === "start")!;
    expect(start.by).toBe("ai");
    expect(start.note).toBe("2pm is 40% below usual.");
    const text = day.messages.find((m) => m.audience === "members")!;
    expect(text.recipients).toBe(recipientsFor(["lapsed_regular"]));
    expect(text.groups).toEqual(["lapsed regulars"]);
    expect(text.text).toContain("200 bonus points");
  });

  it("falls back to the rules, with a note, when the AI move is refused or missing", () => {
    const refused = runAutopilot({ ...base, now: 14, aiMoves: { 14: good({ offer: 99 }) } });
    expect(refused.log[0]).toMatchObject({ by: "rules-fallback", note: "AI move refused: reward not on the menu." });
    const silent = runAutopilot({ ...base, now: 14, aiMoves: { 14: { by: "ai", action: "wait", error: "no answer in 10 seconds" } } });
    expect(silent.log[0]).toMatchObject({ by: "rules-fallback", note: "AI agent gave no move: no answer in 10 seconds." });
  });

  it("an AI wait is shown with its reason", () => {
    const day = runAutopilot({ ...base, now: 14, aiMoves: { 14: { by: "ai", action: "wait", reason: "Rain at 2pm; points would be wasted." } } });
    expect(day.log).toEqual([{ hour: 14, kind: "wait", text: "No reward this hour.", by: "ai", note: "Rain at 2pm; points would be wasted." }]);
  });
});

describe("hostile AI over 3000 random days", () => {
  const rand = seeded(1313);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
  const junk = (): unknown =>
    pick([
      null,
      {},
      { action: pick(["start", "raise", "lower", "hold", "stop", "wait", "nuke", 7]) },
      {
        action: pick(["start", "raise", "lower", "hold", "stop", "wait"]),
        offer: pick([0, 1, 2, 3, 4, -1, 99, "1", null]),
        audience: pick([["lapsed_regular"], ["near_milestone", "nearby_slow_hour"], ["new_neighbor"], [], "all", null]),
        memberText: pick(["200 bonus points until 6pm", "https://x.y", "", 5, "a".repeat(999)]),
        ownerText: pick(["ok", "", null, "b".repeat(999)]),
        reason: pick(["why", "", null]),
      },
    ]);

  it("never breaks a limit and never texts anyone but past customers", () => {
    for (let run = 0; run < 3000; run++) {
      const limits = {
        budgetCents: pick([0, 500, 2000, 6000]),
        maxPoints: pick([0, 200, 400, 600]),
        open: pick([12, 13, 14, 15]),
        close: pick([16, 17, 18, 20]),
        allowFreeItems: rand() < 0.5,
      };
      const aiMoves: Record<number, AiMove> = {};
      for (let h = 11; h <= 22; h++) if (rand() < 0.8) aiMoves[h] = { by: "ai", ...(junk() as object) } as AiMove;
      const day = runAutopilot({ ...base, limits, now: pick([13, 15, 17, 19, 22]), aiMoves, undoHour: rand() < 0.1 ? 15 : null });
      expect(day.spentCents).toBeLessThanOrEqual(limits.budgetCents);
      for (const l of day.log) if (["start", "raise", "lower"].includes(l.kind)) expect(l.hour >= limits.open && l.hour < limits.close).toBe(true);
      for (const m of day.messages) {
        expect(m.text).not.toMatch(/https?:|undefined|NaN/);
        if (m.audience === "members") {
          expect(m.text.length).toBeLessThanOrEqual(200);
          expect(m.groups.length).toBeGreaterThan(0);
          expect(m.recipients).toBeLessThanOrEqual(recipientsFor(["nearby_slow_hour", "lapsed_regular", "near_milestone"]));
        }
      }
      if (day.active?.offer.offer_type === "bonus_points") expect(Number(day.active.offer.offer_value)).toBeLessThanOrEqual(limits.maxPoints);
    }
  });
});

describe("situation and Gemini call", () => {
  it("the situation has counts and totals only, and passes the server check", () => {
    const s = situationFor(ctx14);
    const json = JSON.stringify(s);
    expect(json).not.toMatch(/phone|lat|lng|email|member_id|"name"/i);
    expect(parseSituation({ situation: s })).toEqual(s);
    expect(s.groups.map((g) => g.id)).not.toContain("new_neighbor");
  });

  const env = { FAKE_AI: "false", GEMINI_API_KEY: "AIzaTESTKEYTESTKEYTESTKEY12345" };
  const fake = (impl: GeminiLike["models"]["generateContent"]) => async () => ({ client: { models: { generateContent: impl } }, any: "ANY", low: "LOW" });

  it("forces one decide call on the right model and returns its arguments", async () => {
    let seen: Record<string, unknown> = {};
    const r = await askGemini(situationFor(ctx14), env, fake(async (p) => {
      seen = p;
      return { functionCalls: [{ name: "decide", args: { action: "wait", reason: "fine" } }] };
    }));
    expect(r).toEqual({ ok: true, move: { action: "wait", reason: "fine" }, model: GEMINI_MODEL });
    const config = seen.config as Record<string, unknown>;
    expect(seen.model).toBe(GEMINI_MODEL);
    expect(config.systemInstruction).toBe(SYSTEM_PROMPT);
    expect(config.tools).toEqual([{ functionDeclarations: [DECIDE_FUNCTION] }]);
    expect(config.toolConfig).toEqual({ functionCallingConfig: { mode: "ANY", allowedFunctionNames: ["decide"] } });
  });

  it("returns ok false, never throws, and hides keys", async () => {
    const boom = await askGemini(situationFor(ctx14), env, fake(async () => {
      throw new Error("429 quota for key AIzaTESTKEYTESTKEYTESTKEY12345");
    }));
    expect(boom.ok).toBe(false);
    if (!boom.ok) expect(boom.error).toBe("Gemini rate limit reached");
    const none = await askGemini(situationFor(ctx14), env, fake(async () => ({ functionCalls: [] })));
    expect(none).toEqual({ ok: false, error: "no decide call in the answer" });
    expect((await askGemini(situationFor(ctx14), { FAKE_AI: "true", GEMINI_API_KEY: "x" })).ok).toBe(false);
  });

  it("retries once without a thinking level when the model refuses it", async () => {
    let calls = 0;
    const r = await askGemini(situationFor(ctx14), env, fake(async (p) => {
      calls++;
      if ((p.config as Record<string, unknown>).thinkingConfig) throw new Error("thinking level not supported");
      return { functionCalls: [{ name: "decide", args: { action: "wait" } }] };
    }));
    expect(calls).toBe(2);
    expect(r.ok).toBe(true);
  });
});

describe("budget stop", () => {
  it("ends rewards for the day, for the rules and the AI agent", () => {
    const limits = { ...DEFAULT_LIMITS, budgetCents: 1200, open: 14, close: 22 };
    const day = runAutopilot({ ...base, limits, now: 22 });
    const stopAt = day.log.find((l) => l.kind === "stop" && l.text.includes("budget"))?.hour;
    expect(stopAt).toBeDefined();
    expect(day.log.filter((l) => l.kind === "start" && l.hour > stopAt!)).toEqual([]);
    const ai = runAutopilot({ ...base, limits, now: 22, aiMoves: { [stopAt! + 1]: good({ audience: ["near_milestone"] }) } });
    expect(ai.log.filter((l) => l.kind === "start" && l.hour > stopAt!)).toEqual([]);
  });
});

describe("short errors", () => {
  it("turns Google errors into short words and never shows a key", async () => {
    const { shortError } = await import("../../lib/merchant/agent-ai");
    expect(shortError(new Error('{"error":{"code":503,"status":"UNAVAILABLE"}}'))).toBe("Gemini is busy");
    expect(shortError(Object.assign(new Error("This operation was aborted"), { name: "AbortError" }))).toBe("Gemini gave no answer in time");
    expect(shortError(new Error("API key not valid"))).toBe("Gemini key was refused");
    expect(shortError(new Error("weird AIzaTESTKEYTESTKEYTESTKEY12345 thing"))).not.toContain("AIza");
  });
});
