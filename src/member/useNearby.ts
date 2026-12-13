import { useEffect, useMemo, useRef, useState } from "react";
import type { Card, PlaceWithRewards } from "../../lib/contract";
import type { MemberProfile } from "../lib/ranking";
import { onWalkStart, subscribe, type GeoPoint } from "./location";
import { computeNearby, pushHistory, type NearbyResult } from "./nearby";

interface UseNearbyArgs {
  places: readonly PlaceWithRewards[] | null;
  cards: readonly Card[];
  linkedCardIds: readonly string[];
  /** Optional taste profile from Bilt. */
  profile?: MemberProfile | null;
}

/** Re-ranks on every position from the shared stream (live GPS or replay). */
export function useNearby({ places, cards, linkedCardIds, profile }: UseNearbyArgs): NearbyResult & {
  hasPosition: boolean;
  here: GeoPoint | null;
} {
  const [history, setHistory] = useState<GeoPoint[]>([]);
  const historyRef = useRef<GeoPoint[]>([]);

  useEffect(
    () =>
      subscribe((point) => {
        historyRef.current = pushHistory(historyRef.current, point);
        setHistory(historyRef.current);
      }),
    [],
  );

  useEffect(
    () =>
      onWalkStart(() => {
        historyRef.current = [];
        setHistory([]);
      }),
    [],
  );

  const result = useMemo(
    () => (places ? computeNearby({ history, places, cards, linkedCardIds, profile }) : { heading: null, ranked: [] }),
    [history, places, cards, linkedCardIds, profile],
  );

  return { ...result, hasPosition: history.length > 0, here: history[history.length - 1] ?? null };
}
