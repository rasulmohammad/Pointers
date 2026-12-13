// Cookie helpers for the session and the OAuth sign-in step.

export const SESSION_COOKIE = "pointers_session";
export const OAUTH_COOKIE = "pointers_oauth";

/** Returns the value of a cookie in the request, or null. */
export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const pair of header.split(";")) {
    const eq = pair.indexOf("=");
    if (eq < 0) continue;
    if (pair.slice(0, eq).trim() !== name) continue;
    const raw = pair.slice(eq + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

/** Makes a Set-Cookie value. Without maxAgeSeconds, the cookie ends when the browser closes. */
export function serializeCookie(
  name: string,
  value: string,
  opts: { maxAgeSeconds?: number; httpOnly?: boolean; path?: string },
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  if (opts.maxAgeSeconds !== undefined) parts.push(`Max-Age=${opts.maxAgeSeconds}`);
  parts.push(`Path=${opts.path ?? "/"}`, "SameSite=Lax");
  if (opts.httpOnly ?? true) parts.push("HttpOnly");
  // No Secure flag. The Bilt redirect address is http://localhost, and browsers
  // drop Secure cookies on http.
  return parts.join("; ");
}

/** Makes a Set-Cookie value that deletes the cookie. */
export function clearCookie(name: string): string {
  return serializeCookie(name, "", { maxAgeSeconds: 0 });
}
