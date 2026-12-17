import { useId, useMemo, useState, type FormEvent } from "react";
import { Button, PlaceListSkeleton } from "../ui/components";
import { LoadError, NothingNearby } from "../ui/states";
import { TEXTS_AVAILABLE } from "./authStore";
import { setManualPosition } from "./location";
import { MapView, type MapPlace } from "./MapView";
import { PlaceList, rowDomId } from "./PlaceList";
import { visibleRows } from "./nearby";
import { BottomSheet, sheetInset, type SheetStop } from "../ui/BottomSheet";
import { QUICK_PICKS, findSpot } from "./spots";
import { useNearby } from "./useNearby";
import type { usePlaces } from "./usePlaces";
import "./member.css";
import "./destination.css";

const EMPTY: never[] = [];

const scrollToRow = (id: string) =>
  document.getElementById(rowDomId(id))?.scrollIntoView({ behavior: "smooth", block: "start" });

export const DESTINATION_LABEL = "Type in your destination so we can find places for rewards in the area";

interface DestinationScreenProps {
  places: ReturnType<typeof usePlaces>;
  onOpenSettings: () => void;
}

/**
 * The Nearby screen for a member with live rewards off. No GPS and no nudges.
 * The member types a destination, and the list shows rewards near it.
 */
export function DestinationScreen({ places, onOpenSettings }: DestinationScreenProps) {
  const [destination, setDestination] = useState<string | null>(null);
  const [editing, setEditing] = useState(true);
  const [query, setQuery] = useState("");
  const [miss, setMiss] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Counts picks, so the map centers again when the same place is picked twice.
  const [focusSeq, setFocusSeq] = useState(0);
  /** Pick a place from the list, a pin or the pop-up: outline the row and center the map on it. */
  // The sheet over the full-screen map: the search first, then the list.
  const [sheetStop, setSheetStop] = useState<SheetStop>("half");
  const select = (id: string) => {
    setSelectedId(id);
    setFocusSeq((n) => n + 1);
    // Half: the row and the map both show.
    setSheetStop("half");
  };
  const inputId = useId();
  const data = places.status === "ready" ? places.data : null;

  const { ranked, hasPosition, here } = useNearby({
    places: data?.places ?? null,
    cards: data?.cards ?? EMPTY,
    linkedCardIds: EMPTY,
  });

  const chosen = destination !== null && hasPosition;
  const rows = useMemo(() => (chosen ? visibleRows(ranked, false) : []), [chosen, ranked]);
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

  const pick = (text: string) => {
    const q = text.trim();
    if (!q) return;
    const spot = findSpot(q, data?.places ?? EMPTY);
    if (!spot) {
      setMiss(q);
      return;
    }
    setMiss(null);
    setEditing(false);
    setSelectedId(null);
    setDestination(spot.name);
    setManualPosition(spot.lat, spot.lng);
    setSheetStop("half");
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    pick(query);
  };

  return (
    <main className="member member--map-sheet destination">
      <div className={`member__map member__map--full destination__map${chosen ? "" : " destination__map--off"}`}>
        <MapView
          position={chosen ? here : null}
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
        {!chosen && (
          <div className="destination__veil" aria-hidden="true">
            <svg className="destination__x" viewBox="0 0 100 100" preserveAspectRatio="none">
              <line x1="0" y1="0" x2="100" y2="100" vectorEffect="non-scaling-stroke" />
              <line x1="100" y1="0" x2="0" y2="100" vectorEffect="non-scaling-stroke" />
            </svg>
            <span className="destination__pill">Live rewards are off</span>
          </div>
        )}
      </div>

      <BottomSheet
        stop={sheetStop}
        onStopChange={setSheetStop}
        label="Places near your destination"
        header={chosen && rows.length > 0 ? `${rows.length} places near ${destination}` : "Find places"}
      >
        <div className="member__body member__body--sheet">
          <div className="destination__banner">
            <div className="destination__banner-text">
              <p className="destination__banner-title">Live rewards are off</p>
              <p className="destination__banner-body">{TEXTS_AVAILABLE ? "Turn them on to get a text when a reward is ahead." : "Turn them on to see rewards near you as you walk."}</p>
            </div>
            <Button className="destination__turn-on" onClick={onOpenSettings}>
              Turn on
            </Button>
          </div>

          {editing ? (
            <div className="destination__field">
              <form className="destination__form" onSubmit={submit}>
                <label htmlFor={inputId} className="destination__label">
                  {DESTINATION_LABEL}
                </label>
                <div className="ui-search destination__search">
                  <input
                    id={inputId}
                    className="ui-search__input"
                    type="search"
                    enterKeyHint="search"
                    placeholder="Street or place"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <Button type="submit">Find places</Button>
                </div>
              </form>
              <div className="ui-chips" aria-label="Quick picks">
                {QUICK_PICKS.map((s) => (
                  <button key={s} type="button" className="ui-chip destination__chip" onClick={() => pick(s)}>
                    {s}
                  </button>
                ))}
              </div>
              {miss && (
                <p className="member__message" role="status">
                  We do not know “{miss}” yet. Try a street or a place in Chelsea or the West Village.
                </p>
              )}
            </div>
          ) : (
            destination && (
              <div className="member__spot">
                <p className="member__message" role="status">
                  Showing rewards near {destination}.
                </p>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setQuery("");
                    setEditing(true);
                  }}
                >
                  Change destination
                </Button>
              </div>
            )
          )}

          {places.status === "error" ? (
            <LoadError message={places.message} onRetry={places.retry} />
          ) : places.status === "loading" ? (
            destination !== null && <PlaceListSkeleton rows={3} />
          ) : !chosen ? null : rows.length === 0 ? (
            <NothingNearby />
          ) : (
            <PlaceList rows={rows} selectedId={selectedId} onSelect={select} />
          )}
        </div>
      </BottomSheet>
    </main>
  );
}
