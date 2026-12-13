import type { OfferRule, Place } from "../contract";
import { formatClock } from "./time";

export const TEXT_FOOTER = " Reply YES for directions, STOP to opt out.";

export interface WordingContext {
  place: Pick<Place, "name">;
  rule: Pick<OfferRule, "offer_type" | "offer_value">;
  /** Estimated value from the phone, in cents. */
  valueCents: number;
  /** Clock time, New York, "17:00". The offer ends then. */
  endClock: string;
}

export interface Wording {
  /** The message without the STOP footer. */
  body: string;
  source: "ai" | "template";
}

/** NYC data has names in capitals. "FRANK RIDOLFI" becomes "Frank Ridolfi". Mixed case stays as is. */
export function prettyName(name: string): string {
  if (name !== name.toUpperCase() || !/[A-Z]/.test(name)) return name;
  return name.toLowerCase().replace(/(^|[\s&-])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
}

export function dollars(cents: number): string {
  const d = Math.max(0, cents) / 100;
  return `$${Number.isInteger(d) ? d : d.toFixed(2)}`;
}

/** "Free dessert" to "a free dessert". "500" bonus points to "500 bonus points". */
export function offerPhrase(rule: WordingContext["rule"]): string {
  switch (rule.offer_type) {
    case "free_item": {
      const item = rule.offer_value.replace(/^free\s+/i, "").trim().toLowerCase();
      return `a free ${item}`;
    }
    case "bonus_points":
      // A partner points rate such as "4x".
      if (isPointsRate(rule.offer_value)) return `${rule.offer_value} Bilt points`;
      return `${rule.offer_value} bonus points`;
    case "discount":
      return `${rule.offer_value}% off`;
  }
}

const isPointsRate = (value: string) => /^\d+(\.\d+)?x$/i.test(value);

/** The text at a Bilt partner with no merchant rule. "Near you: La Devozione. Earn 4x Bilt points here today." */
export function partnerBody(ctx: WordingContext): string {
  return `Near you: ${prettyName(ctx.place.name)}. Earn ${offerPhrase(ctx.rule)} here today.`;
}

export function templateBody(ctx: WordingContext): string {
  return (
    `Near you: ${prettyName(ctx.place.name)}. About ${dollars(ctx.valueCents)} back today, ` +
    `and ${offerPhrase(ctx.rule)} just for you until ${formatClock(ctx.endClock)}.`
  );
}

const MAX_BODY = 200;

/** The model may only rephrase. These checks make sure every fact stays. */
export function validateBody(body: string, ctx: WordingContext): boolean {
  const b = body.trim();
  if (!b || b.length > MAX_BODY || /[\r\n]/.test(b)) return false;
  if (/https?:|www\./i.test(b)) return false;
  if (/\p{Extended_Pictographic}/u.test(b)) return false;
  const low = b.toLowerCase();
  if (!low.includes(prettyName(ctx.place.name).toLowerCase())) return false;
  if (!b.includes(dollars(ctx.valueCents))) return false;
  if (!low.includes(offerPhrase(ctx.rule).toLowerCase())) return false;
  if (!low.includes(formatClock(ctx.endClock).toLowerCase())) return false;
  if (/\b(stop|reply)\b/i.test(b)) return false;
  return true;
}

const SYSTEM = [
  "You rewrite one short text message about a nearby offer.",
  "Rules: one or two short sentences, plain friendly words, no emoji, no links, no quotes.",
  "Keep every fact exactly as given: the place name, the dollar amount, the offer words and the end time.",
  "Do not say where the person is. Do not add opt-out or reply words. Output only the message.",
].join(" ");

type Env = Record<string, string | undefined>;

/**
 * AI Gateway wording. FAKE_AI is true unless it is set to "false".
 * Guess: Netlify AI Gateway sets ANTHROPIC_API_KEY and ANTHROPIC_BASE_URL in a deploy,
 * so this uses the Anthropic Messages API shape. Check with Rasul.
 * Any failure or broken fact falls back to the template.
 */
export async function composeBody(
  ctx: WordingContext,
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<Wording> {
  if (ctx.rule.offer_type === "bonus_points" && isPointsRate(ctx.rule.offer_value)) {
    return { body: partnerBody(ctx), source: "template" };
  }
  const fallback: Wording = { body: templateBody(ctx), source: "template" };
  if (env.FAKE_AI !== "false") return fallback;
  const key = env.ANTHROPIC_API_KEY;
  if (!key) return fallback;
  const base = (env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com").replace(/\/$/, "");
  try {
    const res = await fetchImpl(`${base}/v1/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: env.WORDING_MODEL ?? "claude-haiku-5-5",
        max_tokens: 120,
        system: SYSTEM,
        messages: [{ role: "user", content: `Rewrite this message in a warmer voice:\n${templateBody(ctx)}` }],
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text = data.content?.find((c) => c.type === "text")?.text?.trim().replace(/^["']|["']$/g, "");
    if (!text || !validateBody(text, ctx)) return fallback;
    return { body: text, source: "ai" };
  } catch {
    return fallback;
  }
}
