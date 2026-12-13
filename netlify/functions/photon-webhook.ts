import type { ErrorResponse } from "../../lib/contract";
import { handleInboundText } from "../../lib/brain/handlers";
import { buildDeps, useFakePhoton } from "../../lib/brain/runtime";
import { verifySpectrumSignature } from "../../lib/brain/signature";

// POST /api/photon/webhook. Photon calls this when a member texts back (YES, STOP, START).
// Register this URL with Photon: POST https://spectrum.photon.codes/projects/<id>/webhooks/
// Every delivery is signed. With no PHOTON_WEBHOOK_SECRET, only FAKE_PHOTON mode accepts it.
export default async (req: Request): Promise<Response> => {
  if (req.method !== "POST") {
    return Response.json({ error: "use POST" } satisfies ErrorResponse, { status: 405 });
  }
  const rawBody = await req.text();
  const secret = process.env.PHOTON_WEBHOOK_SECRET;

  if (secret) {
    const check = verifySpectrumSignature({
      secret,
      timestamp: req.headers.get("x-spectrum-timestamp"),
      signature: req.headers.get("x-spectrum-signature"),
      rawBody,
    });
    if (!check.ok) return Response.json({ error: check.error } satisfies ErrorResponse, { status: check.status });
  } else if (!useFakePhoton()) {
    // Fail closed. An unsigned webhook could opt any member out or in.
    return Response.json({ error: "PHOTON_WEBHOOK_SECRET is not set" } satisfies ErrorResponse, { status: 503 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "body must be JSON" } satisfies ErrorResponse, { status: 400 });
  }

  try {
    const result = await handleInboundText(buildDeps(), payload);
    return Response.json(result.body, { status: result.status });
  } catch (err) {
    // A 5xx makes Photon retry. STOP is safe to repeat.
    console.error("photon-webhook: error", err);
    return Response.json({ error: "temporary error" } satisfies ErrorResponse, { status: 503 });
  }
};

export const config = { path: "/api/photon/webhook" };
