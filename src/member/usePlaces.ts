import { useCallback, useEffect, useState } from "react";
import type { PlacesResponse } from "../../lib/contract";
import { fetchPlaces } from "./api";

export type PlacesState =
  | { status: "loading" }
  | { status: "ready"; data: PlacesResponse }
  | { status: "error"; message: string };

/** Loads the places for the area one time. retry() loads them again. */
export function usePlaces(): PlacesState & { retry: () => void } {
  const [state, setState] = useState<PlacesState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    fetchPlaces(controller.signal)
      .then((data) => setState({ status: "ready", data }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        console.error(err);
        setState({ status: "error", message: "We could not load places. Check your connection and try again." });
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}
