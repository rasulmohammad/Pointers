import { useEffect, useMemo, useRef, useState } from "react";
import { Button, PlaceListSkeleton, Toggle } from "../ui/components";
import { BottomSheet, sheetInset, type SheetStop } from "../ui/BottomSheet";
import { LoadError, LocationFallback, NothingNearby, WhichPlace } from "../ui/states";
import { DemoControls } from "./DemoControls";
import { setManualPosition } from "./location";
import { MapView, type MapPlace } from "./MapView";
import { PlaceList, rowDomId } from "./PlaceList";
import { LOW_ACCURACY_METRES, shouldAutoStart, visibleRows, whichPlaceChoices } from "./nearby";
import type { StoredSetup } from "./setupStore";
import { QUICK_PICKS, findSpot } from "./spots";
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
  /** Opens the place search instead of live location. No button when it is not given. */
  onSearchInstead?: () => void;
}

const scrollToRow = (id: string) =>
  document.getElementById(rowDomId(id))?.scrollIntoView({ behavior: "smooth", block: "start" });

export function NearbyScreen({ places, setup, location, onChangeCards, onSearchInstead }: NearbyScreenProps) {
  const [showClosed, setShowClosed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Counts picks, so the map centers again when the same place is picked twice.
  const [focusSeq, setFocusSeq] = useState(0);
  // The list sheet over the full-screen map.
  const [sheetStop, setSheetStop] = useState<SheetStop>("half");
  /** Pick a place from the list, a pin or the pop-up: outline the row and center the map on it. */
  const select = (id: string) => {
    setSelectedId(id);
    setFocusSeq((n) => n + 1);
    // Half: the row and the map both show.
    setSheetStop("half");
  };
  const [manualSpot, setManualSpot] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchMiss, setSearchMiss] = useState<string | null>(null);
  const [whichPlaceOff, setWhichPlaceOff] = useState(false);
  const data = places.status === "ready" ? places.data : null;

  const { ranked, hasPosition, here } = useNearby({
    places: data?.places ?? null,
    cards: data?.cards ?? EMPTY,
    linkedCardIds: setup.cardIds,
  });

  const { replies, textCheck } = useNudges({ ranked, here });

  const { status, position, error, updates, start } = location;

  // Start location once when the screen opens. A later stop or a manual spot does not restart it.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStarted.current) return;
    autoStarted.current = true;
    if (shouldAutoStart({ locationOptIn: setup.optIns.location, status })) start();
  }, [setup.optIns.location, status, start]);

  // A live GPS point replaces a manual spot.
  useEffect(() => {
    if (here?.source === "live") setManualSpot(null);
    // Ask "Are you at X or Y?" again only after accuracy was good once.
    if (here && here.accuracy <= LOW_ACCURACY_METRES) setWhichPlaceOff(false);
  }, [here]);

  const rows = useMemo(() => visibleRows(ranked, showClosed), [ranked, showClosed]);
  const pins = useMemo<MapPlace[]>(
    () =>
      rows.map((r, i) => ({
        id: r.place.id,
        name: r.place.name,
        lat: r.place.lat,
        lng: r.place.lng,
        top: i === 0 && r.open !== false,
        closed: r.open === false,
        biltRate: r.place.partner?.bilt_points_rate ?? null,
      })),
    [rows],
  );
  const choices = useMemo(() => (whichPlaceOff ? [] : whichPlaceChoices(ranked, here)), [ranked, here, whichPlaceOff]);
  const hasClosed = ranked.some((r) => r.open === false);

  // Location is denied, not available, or turned off in setup.
  const locationProblem: "denied" | "unavailable" | null =
    error?.kind === "denied"
      ? "denied"
      : status === "error"
        ? "unavailable"
        : !setup.optIns.location && status === "idle"
          ? "denied"
          : null;
  const showSearch = searchOpen || (locationProblem !== null && !manualSpot);
  const showStart = status !== "live" && status !== "asking" && error?.kind !== "denied";
  const waitingForFirstFix = status === "asking" || (status === "live" && !hasPosition);

  // Starting GPS begins a new walk, which clears the manual spot's position. Clear the spot too,
  // so a denial shows the search box again instead of an empty screen.
  const startLive = () => {
    setManualSpot(null);
    setSearchOpen(false);
    setSearchMiss(null);
    start();
  };

  const onSearch = (query: string) => {
    const spot = findSpot(query, data?.places ?? EMPTY);
    if (!spot) {
      setSearchMiss(query);
      return;
    }
    setSearchMiss(null);
    setSearchOpen(false);
    location.stop();
    setManualSpot(spot.name);
    setManualPosition(spot.lat, spot.lng);
  };

  return (
    <main className="member member--map-sheet">
      <div className="member__map member__map--full">
        <MapView
          position={position}
          places={pins}
          height={null}
          bottomInset={sheetInset(sheetStop)}
          focusId={selectedId}
          focusSeq={focusSeq}
          onSelectPlace={(id) => {
            select(id);
            scrollToRow(id);
          }}
        />
      </div>

      <BottomSheet
        stop={sheetStop}
        onStopChange={setSheetStop}
        label="Places near you"
        header={hasPosition && rows.length > 0 ? `${rows.length} places near you` : "Places near you"}
      >
        <div className="member__body member__body--sheet">
          {status === "asking" && (
            <Button block disabled>
              Finding you…
            </Button>
          )}

          {showSearch && (
            <>
              <LocationFallback
                reason={locationProblem ?? "denied"}
                suggestions={QUICK_PICKS}
                onSearch={onSearch}
                onRetry={locationProblem === "unavailable" ? startLive : undefined}
              />
              {searchMiss && (
                <p className="member__message" role="status">
                  We do not know “{searchMiss}” yet. Try a street or a place in Chelsea or the West Village.
                </p>
              )}
            </>
          )}

          {showStart && (
            <>
              <Button
                block
                variant={manualSpot || locationProblem ? "secondary" : "primary"}
                onClick={startLive}
              >
                {manualSpot || locationProblem ? "Use my location instead" : "Show rewards near me"}
              </Button>
              {status === "idle" && !manualSpot && !locationProblem && (
                <p className="member__message">Your route never leaves your phone.</p>
              )}
            </>
          )}

          {onSearchInstead && !showSearch && !manualSpot && (
            <Button variant="secondary" block onClick={onSearchInstead}>
              Search a place instead
            </Button>
          )}

          {manualSpot && !searchOpen && (
            <div className="member__spot">
              <p className="member__message">Showing rewards near {manualSpot}.</p>
              <Button variant="ghost" onClick={() => setSearchOpen(true)}>
                Change place
              </Button>
            </div>
          )}

          {error?.kind === "timeout" && status === "live" && (
            <p role="status" className="member__message">
              {error.message}
            </p>
          )}

          {position && position.source !== "manual" && (
            <p className="member__status" aria-live="polite">
              Accuracy about {Math.round(position.accuracy)} m · {updates} updates
            </p>
          )}

          {choices.length > 0 && (
            <WhichPlace
              options={choices}
              onPick={(id) => {
                setSelectedId(id);
                setWhichPlaceOff(true);
                scrollToRow(id);
              }}
              onNeither={() => setWhichPlaceOff(true)}
            />
          )}

          {places.status === "error" ? (
            <LoadError message={places.message} onRetry={places.retry} />
          ) : places.status === "loading" || waitingForFirstFix ? (
            <PlaceListSkeleton rows={3} />
          ) : !hasPosition ? null : rows.length === 0 ? (
            <NothingNearby onShowClosed={hasClosed && !showClosed ? () => setShowClosed(true) : undefined} />
          ) : (
            <PlaceList rows={rows} selectedId={selectedId} onSelect={select} />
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

          <DemoControls onStopLive={location.stop} replies={replies} textCheck={textCheck} />
        </div>
      </BottomSheet>
    </main>
  );
}
