import { useCallback, useEffect, useRef, useState } from "react";
import type { RankedPlace } from "../lib/ranking";
import { postEvent } from "./api";
import { currentMemberId } from "./authStore";
import { onWalkStart, type GeoPoint } from "./location";
import { initialVisitState, loadDontAsk, nudgeReason, pickNudge, saveDontAsk, stepVisit } from "./nudges";

// Guess: the demo member from lib/fakes. Replace when the app has sign-in.
export const DEMO_MEMBER_ID = "m1";

export interface NudgeView {
  place: RankedPlace;
  message: string;
}

interface UseNudgesArgs {
  ranked: readonly RankedPlace[];
  here: GeoPoint | null;
  memberId?: string;
}

/**
 * Runs the nudge and visit rules on each new position.
 * One "near_partner" event for each place in each walk (page session). One pop-up at a time.
 */
export function useNudges({ ranked, here, memberId = currentMemberId() ?? DEMO_MEMBER_ID }: UseNudgesArgs) {
  const sent = useRef(new Set<string>());
  const visited = useRef(new Set<string>());
  const visitState = useRef(initialVisitState);
  const busy = useRef(false);
  const dontAsk = useRef<Set<string>>(loadDontAsk());
  const [nudge, setNudge] = useState<NudgeView | null>(null);
  const open = useRef(false);

  // A new walk (live start or replay) clears the "sent" and "visited" lists.
  useEffect(
    () =>
      onWalkStart(() => {
        sent.current = new Set();
        visited.current = new Set();
        visitState.current = initialVisitState;
        open.current = false;
        setNudge(null);
      }),
    [],
  );

  useEffect(() => {
    if (!here) return;

    // Visits: stay within 25 m of a partner for about 2 minutes.
    const step = stepVisit(visitState.current, here, ranked, visited.current);
    visitState.current = step.state;
    if (step.visited) {
      const placeId = step.visited;
      visited.current.add(placeId);
      const r = ranked.find((x) => x.place.id === placeId);
      postEvent({ member_id: memberId, place_id: placeId, kind: "visited", value_cents: Math.round(r?.valueCents ?? 0) }).catch(
        (err: unknown) => console.error("visited event failed", err),
      );
    }

    // Nudges: one request in flight and one pop-up at a time.
    if (busy.current || open.current) return;
    const r = pickNudge(ranked, sent.current, dontAsk.current);
    if (!r) return;
    sent.current.add(r.place.id);
    busy.current = true;
    postEvent({ member_id: memberId, place_id: r.place.id, kind: "near_partner", value_cents: Math.round(r.valueCents) })
      .then((res) => {
        if (!res.nudged) return;
        open.current = true;
        setNudge({ place: r, message: res.message ?? nudgeReason(r) });
      })
      .catch((err: unknown) => console.error("near_partner event failed", err))
      .finally(() => {
        busy.current = false;
      });
  }, [here, ranked, memberId]);

  const close = useCallback(() => {
    open.current = false;
    setNudge(null);
  }, []);

  const dontAskHere = useCallback(() => {
    if (nudge) {
      dontAsk.current = new Set(dontAsk.current).add(nudge.place.place.id);
      saveDontAsk(dontAsk.current);
    }
    close();
  }, [nudge, close]);

  return { nudge, close, dontAskHere };
}
