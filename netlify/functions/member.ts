import type { ErrorResponse, MemberOptInResponse } from "../../lib/contract";
import { handleMemberOptIn, parseMemberOptInRequest } from "../../lib/brain/handlers";
import { refuseOnPublicSite } from "../../lib/local-only";
import { checkMemberAccess } from "../../lib/bilt/server";
import { buildDeps, useFakeData } from "../../lib/brain/runtime";

// POST /api/member. Onboarding saves the phone and text opt-in of a web member.
// With location and a phone: opted_in_texts true, so Photon texts reach the member.
// Fakes stay on until FAKE_PLACES=false. Then it uses the database.
export default async (req: Request): Promise<Response> => {
  if (req.method !== "POST") {
    return Response.json({ error: "use POST" } satisfies ErrorResponse, { status: 405 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "body must be JSON" } satisfies ErrorResponse, { status: 400 });
  }

  const denied = await checkMemberAccess(req, body);
  if (denied) return denied;

  // The public site stores no phone number. An opt-out clears the number, so it always works.
  const optOut = (body as { opted_in_texts?: unknown } | null)?.opted_in_texts === false;
  const off = optOut ? null : refuseOnPublicSite();
  if (off) return off;

  if (useFakeData()) {
    const parsed = parseMemberOptInRequest(body);
    if (typeof parsed === "string") return Response.json({ error: parsed } satisfies ErrorResponse, { status: 400 });
    return Response.json({ member_id: parsed.member_id, opted_in_texts: parsed.opted_in_texts } satisfies MemberOptInResponse);
  }

  try {
    const result = await handleMemberOptIn(buildDeps(), body);
    return Response.json(result.body, { status: result.status });
  } catch (err) {
    // The driver error can hold query values. Log the code only, never the phone.
    const code = (err as { cause?: { code?: string } })?.cause?.code;
    console.error("member: database error", code ?? (err instanceof Error ? err.name : "unknown"));
    return Response.json({ error: "database unavailable" } satisfies ErrorResponse, { status: 503 });
  }
};

export const config = { path: "/api/member" };
