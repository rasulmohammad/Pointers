import { createHmac, timingSafeEqual } from "node:crypto";

/** Photon rejects deliveries older than this. Spectrum docs, "Verifying signatures". */
const TOLERANCE_SEC = 5 * 60;

export type SignatureCheck = { ok: true } | { ok: false; status: number; error: string };

/**
 * Check a Spectrum webhook. The signature is "v0=" plus the hex HMAC-SHA256 of
 * "v0:{timestamp}:{rawBody}", keyed by the signing secret. Use the raw body text.
 */
export function verifySpectrumSignature(args: {
  secret: string;
  timestamp: string | null;
  signature: string | null;
  rawBody: string;
  nowSec?: number;
}): SignatureCheck {
  const { secret, timestamp, signature, rawBody } = args;
  if (!timestamp || !signature) return { ok: false, status: 400, error: "missing signature headers" };
  const now = args.nowSec ?? Math.floor(Date.now() / 1000);
  const age = Math.abs(now - Number(timestamp));
  if (!Number.isFinite(age) || age > TOLERANCE_SEC) return { ok: false, status: 400, error: "stale timestamp" };
  const expected = "v0=" + createHmac("sha256", secret).update(`v0:${timestamp}:${rawBody}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, status: 401, error: "bad signature" };
  return { ok: true };
}

/** Sign a body the way Photon does. For tests and for local webhook tests. */
export function signSpectrumBody(secret: string, timestamp: string, rawBody: string): string {
  return "v0=" + createHmac("sha256", secret).update(`v0:${timestamp}:${rawBody}`).digest("hex");
}
