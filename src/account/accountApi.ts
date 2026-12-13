// Calls to the Bilt account endpoints. The server side is in netlify/functions/.

import type { AccountView, AgentContext } from "../../lib/bilt/types";

const opts: RequestInit = { credentials: "same-origin" };

async function failMessage(res: Response): Promise<string> {
  if (res.status === 429) return "Wait a minute before you refresh again.";
  try {
    const body = (await res.json()) as { error?: unknown; message?: unknown };
    const text = body.error ?? body.message;
    if (typeof text === "string" && text) return text;
  } catch {
    // The body was not JSON. Use the default message.
  }
  return `Something went wrong (${res.status}). Try again.`;
}

/** The member's saved account data. Null when not signed in. */
export async function getMe(): Promise<AccountView | null> {
  const res = await fetch("/api/me", opts);
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(await failMessage(res));
  return (await res.json()) as AccountView;
}

/** Syncs the account from Bilt again. Throws with a message for the member. */
export async function refreshMe(): Promise<AccountView> {
  let res: Response;
  try {
    res = await fetch("/api/me/refresh", { ...opts, method: "POST" });
  } catch {
    throw new Error("Could not reach the server. Check your connection.");
  }
  if (!res.ok) throw new Error(await failMessage(res));
  return (await res.json()) as AccountView;
}

/** Compact data for an agent. Null when not signed in. */
export async function getContext(): Promise<AgentContext | null> {
  const res = await fetch("/api/me/context", opts);
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(await failMessage(res));
  return (await res.json()) as AgentContext;
}

export async function logOutBilt(): Promise<void> {
  const res = await fetch("/api/bilt/logout", { ...opts, method: "POST" });
  if (!res.ok) throw new Error(await failMessage(res));
}

/** Signs in as the demo member with simulated data. */
export async function demoLogIn(): Promise<void> {
  const res = await fetch("/api/demo-login", { ...opts, method: "POST" });
  if (!res.ok) throw new Error(await failMessage(res));
}

/** Opens the saved copy of real Bilt data with the secret code. Throws with a message for the member. */
export async function codeLogIn(phone: string, code: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/vault/login", {
      ...opts,
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ phone, code }),
    });
  } catch {
    throw new Error("Could not reach the server. Check your connection.");
  }
  if (!res.ok) throw new Error(await failMessage(res));
}
