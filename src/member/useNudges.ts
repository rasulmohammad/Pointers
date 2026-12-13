import { useCallback, useEffect, useRef, useState } from "react";
import type { RankedPlace } from "../lib/ranking";
import { postEvent } from "./api";
import { currentMemberId } from "./authStore";
import { onWalkStart, type GeoPoint } from "./location";
import { TEXT_DWELL_MS, TEXT_RADIUS_METRES, initialVisitState, stepVisit } from "./nudges";

// Guess: the demo member from lib/fakes. Replace when the app has sign-in.
export const DEMO_MEMBER_ID = "m1";

/** One reply from POST /api/event, for the testing panel in Demo mode. */
export interface ServerReply {
  at: number;
  placeName: string;
  kind: "near_partner" | "visited";
  nudged: boolean;
  reason: string;
}

/** The text check right now: the partner within 200 m and how long the member has stayed. */
export interface TextCheck {
  placeName: string;
  seconds: number;
  sent: boolean;
}

const MAX_REPLIES = 5;

interface UseNudgesArgs {
  ranked: readonly RankedPlace[];
  here: GeoPoint | null;
  memberId?: string;
}

/**
 * Runs the text and visit rules on each new position. The app shows no pop-up: the offer goes by text only.
 * Text: a stay of 1 minute within 200 m of the closest partner sends one "near_partner" event.
 * The first closest partner stays the target while it is within 200 m. Each place gets one event
 * in each walk. The server then decides on the offer and sends the text.
 */
export function useNudges({ ranked, here, memberId = currentMemberId() ?? DEMO_MEMBER_ID }: UseNudgesArgs) {
  const visited = useRef(new Set<string>());
  const visitState = useRef(initialVisitState);
  const texted = useRef(new Set<string>());
  const textState = useRef(initialVisitState);
  const busy = useRef(false);
  const [replies, setReplies] = useState<ServerReply[]>([]);
  const [textCheck, setTextCheck] = useState<TextCheck | null>(null);

  // A new walk (live start or replay) clears the "sent" and "visited" lists.
  useEffect(
    () =>
      onWalkStart(() => {
        visited.current = new Set();
        visitState.current = initialVisitState;
        texted.current = new Set();
        textState.current = initialVisitState;
        setTextCheck(null);
      }),
    [],
  );

  const addReply = useCallback(
    (placeName: string, kind: ServerReply["kind"], res: { nudged: boolean; reason: string }) =>
      setReplies((list) =>
        [{ at: Date.now(), placeName, kind, nudged: res.nudged, reason: res.reason }, ...list].slice(0, MAX_REPLIES),
      ),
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
      postEvent({ member_id: memberId, place_id: placeId, kind: "visited", value_cents: Math.round(r?.valueCents ?? 0) })
        .then((res) => addReply(r?.place.name ?? placeId, "visited", res))
        .catch((err: unknown) => console.error("visited event failed", err));
    }

    // Text: stay within 200 m of the target partner for 1 minute. One request in flight at a time.
    const textStep = stepVisit(textState.current, here, ranked, texted.current, TEXT_RADIUS_METRES, TEXT_DWELL_MS, true);
    textState.current = textStep.state;
    const near = ranked.find((x) => x.place.id === textStep.state.placeId);
    setTextCheck(
      near
        ? {
            placeName: near.place.name,
            seconds: Math.floor((here.timestamp - textStep.state.since) / 1000),
            sent: texted.current.has(near.place.id),
          }
        : null,
    );
    if (textStep.visited && !busy.current) {
      const placeId = textStep.visited;
      const r = ranked.find((x) => x.place.id === placeId);
      if (r) {
        texted.current.add(placeId);
        busy.current = true;
        postEvent({ member_id: memberId, place_id: placeId, kind: "near_partner", value_cents: Math.round(r.valueCents) })
          .then((res) => addReply(r.place.name, "near_partner", res))
          .catch((err: unknown) => console.error("near_partner event failed", err))
          .finally(() => {
            busy.current = false;
          });
      }
    }
  }, [here, ranked, memberId, addReply]);

  return { replies, textCheck };
}
