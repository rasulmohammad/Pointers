// The "vault": a saved copy of one member's real Bilt data on the deployed site.
// Bilt accepts sign-in only from localhost, so the copy is made locally (npm run bilt:capture),
// sent up with npm run bilt:vault, and opened with a secret code (DEMO_VAULT_CODE).
import { createHash, timingSafeEqual } from "node:crypto";
import { SECTION_ORDER, type SectionId, type ToolSnapshot } from "./types";

/** The member that holds the saved copy. Starts with web_, so /api/member and /api/event accept it. */
export const VAULT_MEMBER_ID = "web_vault";
/** A shorter code (or secret) turns the feature off. */
export const MIN_SECRET_LENGTH = 8;
export const MAX_SNAPSHOTS = 500;

/** Null when the env value is missing or too short. */
export function readSecret(name: "DEMO_VAULT_CODE" | "DEMO_VAULT_SECRET", env = process.env): string | null {
  const v = env[name];
  return v && v.length >= MIN_SECRET_LENGTH ? v : null;
}

/** Compares in constant time, so the answer time does not tell how much of the code was right. */
export function secretMatches(given: unknown, expected: string): boolean {
  if (typeof given !== "string") return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(given), h(expected));
}

/** Returns the snapshots, or null when the value is not a valid list. */
export function parseSnapshots(value: unknown): ToolSnapshot[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_SNAPSHOTS) return null;
  const out: ToolSnapshot[] = [];
  for (const v of value as Record<string, unknown>[]) {
    if (!v || typeof v !== "object") return null;
    const { tool, section, ok, data, error, fetched_at } = v;
    if (typeof tool !== "string" || !tool || typeof ok !== "boolean") return null;
    if (typeof fetched_at !== "string" || Number.isNaN(Date.parse(fetched_at))) return null;
    if (error !== null && typeof error !== "string") return null;
    const sec = SECTION_ORDER.includes(section as SectionId) ? (section as SectionId) : "other";
    out.push({ tool, section: sec, ok, data: data ?? null, error, fetched_at });
  }
  return out;
}
