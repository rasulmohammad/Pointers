export type ReplyKind = "YES" | "STOP" | "START" | "HELP" | "UNKNOWN";

const STOP_WORDS = new Set(["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"]);
const YES_WORDS = new Set(["YES", "Y", "YEP", "YEAH", "YA", "SURE", "OK", "OKAY"]);

/**
 * Read a text reply. STOP always wins, even inside a longer text, because a missed
 * STOP is a legal and trust problem. YES must be the first word.
 */
export function parseReply(body: string): ReplyKind {
  const words = body
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.some((w) => STOP_WORDS.has(w))) return "STOP";
  const first = words[0];
  if (!first) return "UNKNOWN";
  if (first === "START" || first === "UNSTOP") return "START";
  if (first === "HELP" || first === "INFO") return "HELP";
  if (YES_WORDS.has(first)) return "YES";
  return "UNKNOWN";
}

export const HELP_TEXT = "Reply YES for directions to your latest offer. Reply STOP to opt out.";

export type ReplyAction = "opted_out" | "already_out" | "restarted" | "directions" | "no_open_offer" | "help";

export interface ReplyInput {
  kind: ReplyKind;
  optedIn: boolean;
  /** The latest offer sent by text that is still open. Null when none. */
  openOffer: { placeName: string; address: string; lat: number; lng: number; offerText: string; points?: boolean; orderUrl?: string } | null;
}

export interface ReplyResult {
  action: ReplyAction;
  /** New value for member.opted_in_texts. Undefined means no change. */
  setOptedIn?: boolean;
  /** Text to send back. Undefined means send nothing. */
  replyText?: string;
}

/** Decide what a text reply does. Pure code. */
export function applyReply(i: ReplyInput): ReplyResult {
  if (i.kind === "STOP") {
    // No reply to a repeated STOP. This avoids a loop.
    if (!i.optedIn) return { action: "already_out" };
    return {
      action: "opted_out",
      setOptedIn: false,
      replyText: "You are unsubscribed. No more texts. Reply START to rejoin.",
    };
  }
  if (i.kind === "START") {
    if (i.optedIn) return { action: "help", replyText: HELP_TEXT };
    return {
      action: "restarted",
      setOptedIn: true,
      replyText: "Welcome back. We will text you offers near you. Reply STOP to opt out.",
    };
  }
  // Only START brings back a member who sent STOP.
  if (!i.optedIn) return { action: "already_out" };
  if (i.kind === "YES") {
    if (!i.openOffer) {
      return { action: "no_open_offer", replyText: "No open offer right now. We will text you the next one." };
    }
    const o = i.openOffer;
    const link = `https://maps.apple.com/?daddr=${o.lat},${o.lng}&dirflg=w`;
    // Points come from paying with Bilt. A merchant offer comes from showing the text.
    const base = o.points
      ? `${o.placeName}, ${o.address}. Walking directions: ${link} Pay with your Bilt card to earn ${o.offerText}.`
      : `${o.placeName}, ${o.address}. Walking directions: ${link} Show this text for ${o.offerText}.`;
    return {
      action: "directions",
      replyText: o.orderUrl ? `${base} Order ahead and pay with Bilt: ${o.orderUrl}` : base,
    };
  }
  return { action: "help", replyText: HELP_TEXT };
}
