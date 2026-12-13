// Calls to the live Bilt functions (netlify/functions/bilt-live.ts).
// Every call has a timeout. A failure never blocks the app: the list then uses our own rates.

import type { AvailabilityAnswer, BookAnswer, BookRequest, NearbyAnswer } from "../../../lib/bilt/live-types";

/** Search and availability must be quick while walking. */
export const READ_TIMEOUT_MS = 5000;
/** A booking can take longer. */
export const BOOK_TIMEOUT_MS = 20000;

export class BiltClientError extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 when the server did not answer. */
    readonly status: number,
  ) {
    super(message);
    this.name = "BiltClientError";
  }
}

async function request<T>(url: string, init: RequestInit, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, { ...init, credentials: "same-origin", signal: controller.signal });
  } catch {
    throw new BiltClientError("Could not reach Bilt. Check your connection.", 0);
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    let message = `Bilt could not answer (${res.status}).`;
    try {
      const body = (await res.json()) as { error?: unknown };
      if (typeof body.error === "string") message = body.error;
    } catch {
      // Not JSON. Keep the default message.
    }
    throw new BiltClientError(message, res.status);
  }
  return (await res.json()) as T;
}

/** Restaurants that earn Bilt points near a position. */
export function fetchBiltNearby(lat: number, lng: number): Promise<NearbyAnswer> {
  const q = new URLSearchParams({ lat: lat.toFixed(4), lng: lng.toFixed(4) });
  return request<NearbyAnswer>(`/api/bilt/nearby?${q}`, {}, READ_TIMEOUT_MS);
}

/** Open tables for the next few hours. */
export function fetchAvailability(catalogId: string, partySize: number): Promise<AvailabilityAnswer> {
  const q = new URLSearchParams({ catalogId, party: String(partySize) });
  return request<AvailabilityAnswer>(`/api/bilt/availability?${q}`, {}, READ_TIMEOUT_MS);
}

/** Books one table on the member's real Bilt account. Call it only from the confirm step. */
export function bookBiltTable(req: BookRequest): Promise<BookAnswer> {
  return request<BookAnswer>(
    "/api/bilt/book",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req) },
    BOOK_TIMEOUT_MS,
  );
}
