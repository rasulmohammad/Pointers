// Keeps a fresh Bilt search for the member's position, without a call on every GPS update.

import { useEffect, useRef, useState } from "react";
import { walkingDistance, type LatLng } from "../../lib/geo";
import { fetchBiltNearby } from "./client";
import { toBiltVenue, type BiltVenue } from "./match";

/** Search again after the member moves this far from the last search point. */
export const SEARCH_AGAIN_METRES = 150;
/** Search again after this time, also when the member does not move. */
export const SEARCH_AGAIN_MS = 3 * 60 * 1000;
/** After a failed search, wait this long before the next try. */
export const RETRY_AFTER_FAIL_MS = 60 * 1000;

export interface BiltNearbyState {
  venues: BiltVenue[];
  /** Where the last good search was made. Distances for matching start here. */
  searchPoint: LatLng | null;
  simulated: boolean;
  /** True when the last search failed. The list then keeps the last good result, or our own rates. */
  failed: boolean;
}

export interface SearchMemory {
  point: LatLng;
  at: number;
  ok: boolean;
}

/** True when a new search is due. Pure, so it is easy to test. */
export function searchDue(here: LatLng, now: number, last: SearchMemory | null): boolean {
  if (!last) return true;
  const wait = last.ok ? SEARCH_AGAIN_MS : RETRY_AFTER_FAIL_MS;
  if (now - last.at >= wait) return true;
  return last.ok && walkingDistance(last.point, here) >= SEARCH_AGAIN_METRES;
}

const EMPTY: BiltNearbyState = { venues: [], searchPoint: null, simulated: false, failed: false };

/** `here` is the latest position, or null. `enabled` is false when the member is not signed in with Bilt. */
export function useBiltNearby(here: LatLng | null, enabled: boolean): BiltNearbyState {
  const [state, setState] = useState<BiltNearbyState>(EMPTY);
  const last = useRef<SearchMemory | null>(null);
  const busy = useRef(false);

  const lat = here?.lat;
  const lng = here?.lng;

  useEffect(() => {
    if (!enabled || lat === undefined || lng === undefined || busy.current) return;
    const point = { lat, lng };
    const now = Date.now();
    if (!searchDue(point, now, last.current)) return;

    busy.current = true;
    fetchBiltNearby(lat, lng)
      .then((answer) => {
        last.current = { point, at: Date.now(), ok: true };
        const venues = answer.merchants.map(toBiltVenue).filter((v): v is BiltVenue => v !== null);
        setState({ venues, searchPoint: point, simulated: answer.simulated, failed: false });
      })
      .catch(() => {
        last.current = { point, at: Date.now(), ok: false };
        setState((s) => ({ ...s, failed: true }));
      })
      .finally(() => {
        busy.current = false;
      });
  }, [enabled, lat, lng]);

  return enabled ? state : EMPTY;
}
