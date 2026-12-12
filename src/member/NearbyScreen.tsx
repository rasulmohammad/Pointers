import { useMemo, useState } from "react";
import { Button, NudgePopup, PlaceListSkeleton, Toggle } from "../ui/components";
import { DemoControls } from "./DemoControls";
import { MapView, type MapPlace } from "./MapView";
import { PlaceList, rowDomId } from "./PlaceList";
import { nudgeWhere } from "./nudges";
import { visibleRows } from "./nearby";
import type { StoredSetup } from "./setupStore";
import type { LiveLocation } from "./useLiveLocation";
import { useNearby } from "./useNearby";
import { useNudges } from "./useNudges";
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const data = places.status === "ready" ? places.data : null;

  const { ranked, hasPosition, here } = useNearby({
    places: data?.places ?? null,
    cards: data?.cards ?? EMPTY,
    linkedCardIds: setup.cardIds,
  });

  const { nudge, close, dontAskHere } = useNudges({ ranked, here });

  const showMe = () => {
    if (!nudge) return;
    const id = nudge.place.place.id;
    setSelectedId(id);
    close();
    document.getElementById(rowDomId(id))?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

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
          <PlaceList rows={rows} selectedId={selectedId} onSelect={setSelectedId} />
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

        <DemoControls onStopLive={location.stop} />
      </section>

      <NudgePopup
        open={nudge !== null}
        placeName={nudge?.place.place.name ?? ""}
        message={nudge?.message ?? ""}
        valueCents={Math.round(nudge?.place.valueCents ?? 0)}
        whereText={nudge ? nudgeWhere(nudge.place) : ""}
        onShowMe={showMe}
        onNotNow={close}
        onDontAskHere={dontAskHere}
      />
    </main>
  );
}
