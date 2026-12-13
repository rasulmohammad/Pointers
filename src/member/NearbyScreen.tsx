import { useEffect, useMemo, useState } from "react";
import { walkingDistance } from "../lib/geo";
import type { MemberProfile } from "../lib/ranking";
import { Button, NudgePopup, PlaceListSkeleton, Toggle } from "../ui/components";
import { estimateBiltPoints } from "../ui/points";
import { LoadError, LocationFallback, NothingNearby, WhichPlace } from "../ui/states";
import { BiltBookCard, BiltStatusCard } from "./bilt/BiltCards";
import { withBiltRates } from "./bilt/match";
import type { BiltStatus } from "./bilt/status";
import { useBiltNearby } from "./bilt/useBiltNearby";
import { DemoControls } from "./DemoControls";
import { setManualPosition } from "./location";
import { MapView, type MapPlace } from "./MapView";
import { PlaceList, rowDomId } from "./PlaceList";
import { LOW_ACCURACY_METRES, visibleRows, whichPlaceChoices } from "./nearby";
import { nudgeWhere } from "./nudges";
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
  /** The member's Bilt data. Null when the member is not signed in with Bilt. */
  bilt?: { status: BiltStatus | null; profile: MemberProfile | null } | null;
}

// A mouse or trackpad means a computer. Computers need other steps to turn location on.
const isComputer = () => typeof window !== "undefined" && window.matchMedia?.("(pointer: fine)").matches === true;

const scrollToRow = (id: string) =>
  document.getElementById(rowDomId(id))?.scrollIntoView({ behavior: "smooth", block: "center" });

export function NearbyScreen({ places, setup, location, onChangeCards, bilt = null }: NearbyScreenProps) {
  const [showClosed, setShowClosed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [manualSpot, setManualSpot] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchMiss, setSearchMiss] = useState<string | null>(null);
  const [whichPlaceOff, setWhichPlaceOff] = useState(false);
  const data = places.status === "ready" ? places.data : null;
  const [biltPoint, setBiltPoint] = useState<{ lat: number; lng: number } | null>(null);

  // Live Bilt partners and rates near the member. Matched once for each Bilt search, not on each GPS update.
  const biltNearby = useBiltNearby(biltPoint, bilt !== null);
  const withBilt = useMemo(() => {
    const from = biltNearby.searchPoint;
    if (!data || !from) return null;
    return withBiltRates(data.places, biltNearby.venues, (p) => walkingDistance(from, p));
  }, [data, biltNearby.venues, biltNearby.searchPoint]);

  const { ranked, hasPosition, here } = useNearby({
    places: withBilt?.places ?? data?.places ?? null,
    cards: data?.cards ?? EMPTY,
    linkedCardIds: setup.cardIds,
    profile: bilt?.profile ?? null,
  });

  useEffect(() => {
    if (here) setBiltPoint({ lat: here.lat, lng: here.lng });
  }, [here]);

  const selectedVenue = selectedId ? withBilt?.venueByPlace.get(selectedId) ?? null : null;
  const selectedRow = selectedId ? ranked.find((r) => r.place.id === selectedId) ?? null : null;

  const { nudge, close, dontAskHere } = useNudges({ ranked, here });

  const { status, position, error, updates, start } = location;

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
        lat: r.place.lat,
        lng: r.place.lng,
        top: i === 0 && r.open !== false,
        closed: r.open === false,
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
  const onComputer = useMemo(isComputer, []);
  // On a phone the browser does not ask again after a "no". On a computer the member can
  // allow location in the address bar, so a retry can work.
  const showStart = status !== "live" && status !== "asking" && (error?.kind !== "denied" || onComputer);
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

  const showMe = () => {
    if (!nudge) return;
    const id = nudge.place.place.id;
    setSelectedId(id);
    close();
    scrollToRow(id);
  };

  return (
    <main className="member">
      <div className="member__map member__map--tall">
        <MapView position={position} places={pins} height={null} />
      </div>

      <section className="member__body">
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
            {onComputer && locationProblem && (
              <p className="member__message">
                On a computer, allow location for this site in the address bar. On a Mac, also turn on Location
                Services for your browser in System Settings, Privacy and Security.
              </p>
            )}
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
              <p className="member__message">
                {bilt ? "Bilt search uses your location to find places near you." : "Your route never leaves your phone."}
              </p>
            )}
          </>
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

        {bilt && hasPosition && (
          <BiltStatusCard status={bilt.status} liveRates={withBilt !== null} failed={biltNearby.failed} />
        )}

        {bilt && selectedVenue?.isPartner && selectedRow && (
          <BiltBookCard key={selectedVenue.catalogId} placeName={selectedRow.place.name} venue={selectedVenue} />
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
        points={nudge ? estimateBiltPoints(nudge.place.place.cuisine, nudge.place.place.partner?.bilt_points_rate ?? null) : 0}
        whereText={nudge ? nudgeWhere(nudge.place) : ""}
        onShowMe={showMe}
        onNotNow={close}
        onDontAskHere={dontAskHere}
      />
    </main>
  );
}
