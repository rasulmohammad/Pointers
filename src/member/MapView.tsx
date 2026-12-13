import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, CircleMarker, MapContainer, Marker, Tooltip, useMap } from "react-leaflet";
import { formatRate } from "../ui/format";
import { LOCATION_MARK_SIZE, locationMarkHtml } from "../ui/LocationMark";
import { TOP_PLACE_MARK_HEIGHT, TOP_PLACE_MARK_WIDTH, topPlaceMarkHtml } from "../ui/TopPlaceMark";
import { VectorBaseMap } from "../ui/VectorBaseMap";
import type { GeoPoint } from "./location";
import "./member.css";

// Chelsea Market. The map starts here before the first position arrives.
const START_CENTER: [number, number] = [40.7424, -74.0061];
const START_ZOOM = 17;

/**
 * "You are here": the brand mark on a black badge (src/ui/LocationMark.tsx).
 * Plain HTML, not an SVG path, so iOS Safari shows the token colors.
 * If Bilt says no to the logo, use locationMarkHtml("dot").
 */
const meIcon = L.divIcon({
  html: locationMarkHtml(),
  className: "ui-locmark-icon",
  iconSize: [LOCATION_MARK_SIZE, LOCATION_MARK_SIZE],
  iconAnchor: [LOCATION_MARK_SIZE / 2, LOCATION_MARK_SIZE / 2],
});

/** Radius in px of the circle for each place. Every place has the same size. */
const PIN_RADIUS = 7;

/**
 * When true, the top place shows as a red pin (TopPlaceMark). When false, it is a circle like all other places.
 * Off for now: the team chose same-size circles. The pin code stays here for later.
 */
const SHOW_TOP_PIN = false;

/** The red pin for the top place (the best points or perk right now). Only an open place is the top place. */
const TOP_ICON = L.divIcon({
  html: topPlaceMarkHtml(),
  className: "ui-topmark-icon",
  iconSize: [TOP_PLACE_MARK_WIDTH, TOP_PLACE_MARK_HEIGHT],
  // The tip of the pin is on the place.
  iconAnchor: [TOP_PLACE_MARK_WIDTH / 2, TOP_PLACE_MARK_HEIGHT],
  // The name label sits above the head of the pin.
  tooltipAnchor: [0, -TOP_PLACE_MARK_HEIGHT],
});

/** Tap area around each pin: 22 px radius, a 44 px circle (a fingertip). */
const TAP_RADIUS = 22;

export interface MapPlace {
  id: string;
  /** Shown in a small label when the pointer is over the pin. */
  name: string;
  lat: number;
  lng: number;
  /** The best place right now gets a larger pin. */
  top: boolean;
  closed: boolean;
  /** The Bilt multiplier stored for the place (bilt_points_rate). The label shows it after the name, for example "4x". */
  biltRate?: number | null;
}

/**
 * The text of the pin label: the name, then the multiplier in the color of the pin.
 * A place with no Bilt rate shows only its name.
 */
function PinLabel({ place }: { place: MapPlace }) {
  const rate = place.biltRate ?? 0;
  return (
    <>
      {place.name}
      {rate > 0 && (
        <>
          {" · "}
          <span className={place.closed ? "ui-map-tip__rate ui-map-tip__rate--closed" : "ui-map-tip__rate"}>
            {formatRate(rate)}
          </span>
        </>
      )}
    </>
  );
}

interface MapViewProps {
  position: GeoPoint | null;
  places?: readonly MapPlace[];
  /** Height in px. Null: no fixed height, so CSS sets it (see `.member__map--tall`). */
  height?: number | null;
  onSelectPlace?: (id: string) => void;
  /** The picked place. When `focusSeq` changes, the map moves to center it and stops following the member. */
  focusId?: string | null;
  focusSeq?: number;
  /** Px at the bottom of the map that a sheet covers. Centering then uses the visible part above it. */
  bottomInset?: number;
}

/** Pans so that `ll` sits in the middle of the part of the map that the bottom sheet does not cover. */
function panVisible(map: L.Map, ll: L.LatLngExpression, bottomInset: number, zoom?: number) {
  const z = zoom ?? map.getZoom();
  const target = bottomInset ? map.unproject(map.project(ll, z).add([0, bottomInset / 2]), z) : ll;
  if (zoom === undefined) map.panTo(target, { animate: true });
  else map.setView(target, z, { animate: true });
}

/** Map event fired when the member picks a place (pin, list or pop-up). */
const PLACE_FOCUS = "placefocus";

/** Moves the map to center the picked place each time `seq` changes. */
function FocusPlace({
  places,
  id,
  seq,
  inset,
}: {
  places: readonly MapPlace[];
  id: string | null;
  seq: number;
  inset: number;
}) {
  const map = useMap();
  const placesRef = useRef(places);
  placesRef.current = places;
  const insetRef = useRef(inset);
  insetRef.current = inset;
  useEffect(() => {
    if (!seq || !id) return;
    const p = placesRef.current.find((x) => x.id === id);
    if (!p) return;
    map.fire(PLACE_FOCUS);
    panVisible(map, [p.lat, p.lng], insetRef.current);
  }, [map, id, seq]);
  return null;
}

/**
 * Tap areas: an invisible circle around each pin, about a fingertip wide,
 * so a tap on a phone hits the pin as easily as a mouse click.
 * A tap picks the place. The screen then outlines its row, and FocusPlace centers the map on it.
 * The top place is last, so it wins where two areas overlap.
 */
function PinTapAreas({
  places,
  fill,
  onSelectPlace,
}: {
  places: readonly MapPlace[];
  fill: string;
  onSelectPlace?: (id: string) => void;
}) {
  const select = (p: MapPlace) => {
    // The screen picks the place. FocusPlace then centers the map on it.
    onSelectPlace?.(p.id);
  };
  return (
    <>
      {[...places]
        .sort((a, b) => Number(a.top) - Number(b.top))
        .map((p) => (
          <CircleMarker
            key={`${p.id}-tap`}
            center={[p.lat, p.lng]}
            radius={TAP_RADIUS}
            pathOptions={{ stroke: false, fillColor: fill, fillOpacity: 0, className: "member-map__tap" }}
            eventHandlers={{ click: () => select(p) }}
          >
            {/* Name label on hover. On a phone, Leaflet shows it on tap. Style: .ui-map-tip in src/ui/ui.css.
                When SHOW_TOP_PIN is on, the top place has its label on the red pin (in MapView). */}
            {!(SHOW_TOP_PIN && p.top) && (
              <Tooltip direction="top" offset={[0, -PIN_RADIUS - 4]} opacity={1} className="ui-map-tip">
                <PinLabel place={p} />
              </Tooltip>
            )}
          </CircleMarker>
        ))}
    </>
  );
}

/**
 * Moves the map to follow the dot. A drag or a picked place stops it.
 * Then a round return button shows: it moves the map to the dot and starts following again.
 */
function FollowDot({ position, inset }: { position: GeoPoint | null; inset: number }) {
  const map = useMap();
  const [following, setFollowing] = useState(true);
  const button = useRef<HTMLButtonElement>(null);
  // The return button moves and zooms the map itself. Then the follow effect must not pan again
  // at once, because a pan stops the zoom animation half way.
  const skipNextPan = useRef(false);
  // A pinch or wheel zoom keeps following, but the button shows, so the member can reset the zoom.
  const [zoom, setZoom] = useState(() => map.getZoom());

  useEffect(() => {
    const stop = () => setFollowing(false);
    const onZoom = () => setZoom(map.getZoom());
    // A drag or a picked place means the member looks elsewhere: stop moving the map to the dot.
    map.on("dragstart", stop);
    map.on(PLACE_FOCUS, stop);
    map.on("zoomend", onZoom);
    return () => {
      map.off("dragstart", stop);
      map.off(PLACE_FOCUS, stop);
      map.off("zoomend", onZoom);
    };
  }, [map]);

  useEffect(() => {
    if (skipNextPan.current) {
      skipNextPan.current = false;
      return;
    }
    if (position && following) {
      panVisible(map, [position.lat, position.lng], inset);
    }
  }, [map, position, following, inset]);

  // A tap on the button must not also tap or drag the map under it.
  useEffect(() => {
    if (button.current) {
      L.DomEvent.disableClickPropagation(button.current);
      L.DomEvent.disableScrollPropagation(button.current);
    }
  }, [following, zoom, position === null]);

  if (!position || (following && zoom === START_ZOOM)) return null;

  return (
    <button
      ref={button}
      type="button"
      className="member-map__back"
      aria-label="Back to my location"
      title="Back to my location"
      onClick={() => {
        // Back to the member at the start zoom, as when the map first opened.
        panVisible(map, [position.lat, position.lng], inset, START_ZOOM);
        skipNextPan.current = true;
        setFollowing(true);
      }}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="3.5" fill="currentColor" />
        <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

/**
 * Reads a brand token (docs/brand.md) from the page. Leaflet writes colors as SVG attributes,
 * and iOS Safari did not apply class-based colors to them (the shapes showed Leaflet's default blue).
 * So the map passes the token values to Leaflet directly.
 */
function token(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

function useMapColors() {
  return useMemo(
    () => ({
      bg: token("--color-bg", "#ffffff"),
      text: token("--color-text", "#111111"),
      accent: token("--color-accent", "#0b7a4b"),
      closed: token("--color-border", "#6b6b6b"),
      me: token("--color-text", "#111111"),
    }),
    [],
  );
}

export function MapView({
  position,
  places = [],
  height = 280,
  onSelectPlace,
  focusId = null,
  focusSeq = 0,
  bottomInset = 0,
}: MapViewProps) {
  const c = useMapColors();
  return (
    <MapContainer
      center={position ? [position.lat, position.lng] : START_CENTER}
      zoom={START_ZOOM}
      style={height === null ? { width: "100%" } : { height, width: "100%" }}
      zoomControl={false}
    >
      {/* Plain base map in the UI's colors: src/ui/mapStyle.ts. */}
      <VectorBaseMap />
      {/* Visible pins: one same-size circle for each place. The circles take no taps: the tap areas below do.
          When SHOW_TOP_PIN is on, the red pin of the top place is taller than its tap area, so the pin takes taps too. */}
      {places.map((p) =>
        SHOW_TOP_PIN && p.top ? (
          <Marker
            key={p.id}
            position={[p.lat, p.lng]}
            icon={TOP_ICON}
            keyboard={false}
            zIndexOffset={500}
            eventHandlers={{ click: () => onSelectPlace?.(p.id) }}
          >
            <Tooltip direction="top" offset={[0, -4]} opacity={1} className="ui-map-tip">
              <PinLabel place={p} />
            </Tooltip>
          </Marker>
        ) : (
          <CircleMarker
            key={p.id}
            center={[p.lat, p.lng]}
            radius={PIN_RADIUS}
            pathOptions={{
              color: c.bg,
              fillColor: p.closed ? c.closed : c.accent,
              weight: 2,
              opacity: 1,
              fillOpacity: 1,
              interactive: false,
            }}
          />
        ),
      )}
      <PinTapAreas places={places} fill={c.bg} onSelectPlace={onSelectPlace} />
      {position && (
        <>
          <Circle
            center={[position.lat, position.lng]}
            radius={position.accuracy}
            pathOptions={{ color: c.me, fillColor: c.me, weight: 1, opacity: 0.3, fillOpacity: 0.06, interactive: false }}
          />
          <Marker
            position={[position.lat, position.lng]}
            icon={meIcon}
            interactive={false}
            keyboard={false}
            zIndexOffset={1000}
          />
        </>
      )}
      <FollowDot position={position} inset={bottomInset} />
      <FocusPlace places={places} id={focusId} seq={focusSeq} inset={bottomInset} />
    </MapContainer>
  );
}
