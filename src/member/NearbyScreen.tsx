import { useMemo, useState } from "react";
import { Button, PlaceListSkeleton, Toggle } from "../ui/components";
import { MapView, type MapPlace } from "./MapView";
import { PlaceList } from "./PlaceList";
import { visibleRows } from "./nearby";
import type { StoredSetup } from "./setupStore";
import type { LiveLocation } from "./useLiveLocation";
import { useNearby } from "./useNearby";
import type { usePlaces } from "./usePlaces";
import "./member.css";

const EMPTY: never[] = [];

interface NearbyScreenProps {
  places: ReturnType<typeof usePlaces>;
  setup: StoredSetup;
  location: LiveLocation;
  onChangeCards: () => void;
}

export function NearbyScreen({ places, setup, location, onChangeCards }: NearbyScreenProps) {
  const [showClosed, setShowClosed] = useState(false);
  const data = places.status === "ready" ? places.data : null;

  const { ranked, hasPosition } = useNearby({
    places: data?.places ?? null,
    cards: data?.cards ?? EMPTY,
    linkedCardIds: setup.cardIds,
  });

  const rows = useMemo(() => visibleRows(ranked, showClosed), [ranked, showClosed]);
  const pins = useMemo<MapPlace[]>(
    () =>
      rows.map((r, i) => ({
        id: r.place.id,
        lat: r.place.lat,
        lng: r.place.lng,
        top: i === 0 && r.open !== false,
        closed: r.open === false,
      })),
    [rows],
  );

  const { status, position, error, updates, start } = location;
  const waitingForFirstFix = status === "asking" || (status === "live" && !hasPosition);

  return (
    <main className="member">
      <div className="member__map">
        <MapView position={position} places={pins} />
      </div>

      <section className="member__body">
        {status !== "live" && (
          <>
            <Button block onClick={start} disabled={status === "asking"}>
              {status === "asking" ? "Finding you…" : "Show rewards near me"}
            </Button>
            {status === "idle" && <p className="member__message">Your route never leaves your phone.</p>}
          </>
        )}

        {error && (
          <p role="alert" className="member__error">
            {error.message}
          </p>
        )}

        {position && (
          <p className="member__status" aria-live="polite">
            Accuracy about {Math.round(position.accuracy)} m · {updates} updates
          </p>
        )}

        {places.status === "error" ? (
          <>
            <p role="alert" className="member__error">
              {places.message}
            </p>
            <Button variant="secondary" block onClick={places.retry}>
              Try again
            </Button>
          </>
        ) : places.status === "loading" || waitingForFirstFix ? (
          <PlaceListSkeleton rows={3} />
        ) : hasPosition && rows.length === 0 ? (
          <p className="member__message">Nothing worth stopping for right now. Enjoy the walk.</p>
        ) : (
          <PlaceList rows={rows} />
        )}

        {hasPosition && (
          <Toggle
            label="Show closed places"
            description="Closed places show greyed out at the end of the list."
            checked={showClosed}
            onChange={setShowClosed}
          />
        )}

        <Button variant="ghost" block onClick={onChangeCards}>
          Change linked cards
        </Button>
      </section>
    </main>
  );
}
