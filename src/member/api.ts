/// <reference types="vite/client" />
// Calls from the member app to our Netlify Functions.
// Privacy rule: never send lat, lng or a route. The server gets an area or a place id only.

import type { EventRequest, EventResponse, PlacesResponse } from "../../lib/contract";
import { fakeEventResponse } from "./fixtures";

export const AREA = "chelsea-west-village";

/** GET /api/places. The app calls this one time and ranks the places on the phone. */
export async function fetchPlaces(signal?: AbortSignal): Promise<PlacesResponse> {
  try {
    const res = await fetch(`/api/places?area=${encodeURIComponent(AREA)}`, { signal });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.includes("application/json")) {
      throw new Error(`GET /api/places failed with status ${res.status}`);
    }
    return (await res.json()) as PlacesResponse;
  } catch (err) {
    // Plain `vite` has no functions. In local dev only, fall back to the shared fakes.
    // `netlify dev` serves the real function, so this branch does not run there.
    if (import.meta.env.DEV && !(err instanceof DOMException && err.name === "AbortError")) {
      console.warn("Using lib/fakes for /api/places (local dev only):", err);
      const { fakePlacesResponse } = await import("../../lib/fakes");
      return fakePlacesResponse;
    }
    throw err;
  }
}

// ---------- POST /api/event ----------

/**
 * Sends "near partner X" or "visited X". The body has ids and a value only, never a position.
 * Until Bek's function is on main, a 404 falls back to a local fake. Other errors throw.
 */
export async function postEvent(body: EventRequest, signal?: AbortSignal): Promise<EventResponse> {
  const res = await fetch("/api/event", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  }).catch((err: unknown) => {
    if (import.meta.env.DEV) return null; // plain `vite`: no functions
    throw err;
  });

  const isJson = res?.headers.get("content-type")?.includes("application/json") ?? false;
  if (!res || res.status === 404 || (import.meta.env.DEV && !isJson)) {
    console.warn("POST /api/event is not available. Using the local fake.");
    return fakeEventResponse(body);
  }
  if (!res.ok) throw new Error(`POST /api/event failed with status ${res.status}`);
  return (await res.json()) as EventResponse;
}
