/// <reference types="vite/client" />
// Saves the member's live rewards choice on the server (POST /api/member).
// The body has the member id, the phone number and the text opt-in. Never a position.

export interface MemberOptInBody {
  member_id: string;
  phone: string | null;
  opted_in_texts: boolean;
}

/**
 * POST /api/member. Plain `vite` has no functions. In local dev only, a failed request,
 * a 404 or a non-JSON answer logs a warning and resolves. Otherwise a non-OK answer throws.
 */
export async function saveMemberOptIn(body: MemberOptInBody): Promise<void> {
  const res = await fetch("/api/member", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch((err: unknown) => {
    if (import.meta.env.DEV) return null; // plain `vite`: no functions
    throw err;
  });

  const isJson = res?.headers.get("content-type")?.includes("application/json") ?? false;
  if (import.meta.env.DEV && (!res || res.status === 404 || !isJson)) {
    console.warn("POST /api/member is not available. The opt-in is saved on this device only.");
    return;
  }
  // `res` is null only in dev, and the branch above returns then.
  if (!res?.ok) throw new Error(`POST /api/member failed with status ${res?.status}`);
}
