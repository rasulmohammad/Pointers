import type { ErrorResponse } from "./contract";

/**
 * The merchant write routes have no sign-in, so they work only on a laptop under `netlify dev` (it sets NETLIFY_DEV).
 * Returns a 403 response on the deployed site, or null when the route may run.
 */
export function refuseOnPublicSite(env: Record<string, string | undefined> = process.env): Response | null {
  if (env.NETLIFY_DEV === "true") return null;
  return Response.json({ error: "this is off on the public demo" } satisfies ErrorResponse, { status: 403 });
}
