/// <reference types="vite/client" />
// Calls from the member app to our Netlify Functions.
// Privacy rule: never send lat, lng or a route. The server gets an area or a place id only.

import type { PlacesResponse } from "../../lib/contract";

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
