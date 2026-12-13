import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, CircleMarker, MapContainer, Marker, Tooltip, useMap } from "react-leaflet";
import { LOCATION_MARK_SIZE, locationMarkHtml } from "../ui/LocationMark";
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

/** Pin size in px: the best place right now is larger. */
const pinRadius = (p: { top: boolean }) => (p.top ? 11 : 7);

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
}

interface MapViewProps {
  position: GeoPoint | null;
  places?: readonly MapPlace[];
  /** Height in px. Null: no fixed height, so CSS sets it (see `.member__map--tall`). */
  height?: number | null;
  onSelectPlace?: (id: string) => void;
}

/** Map event fired when the member taps a pin. */
const PIN_SELECT = "pinselect";

/**
 * Tap areas: an invisible circle around each pin, about a fingertip wide,
 * so a tap on a phone hits the pin as easily as a mouse click.
 * A tap selects the place and moves the map to center the pin.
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
  const map = useMap();
  const select = (p: MapPlace) => {
    map.fire(PIN_SELECT);
    map.panTo([p.lat, p.lng], { animate: true });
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
            {/* Name label on hover. On a phone, Leaflet shows it on tap. Style: .ui-map-tip in src/ui/ui.css. */}
            <Tooltip direction="top" offset={[0, -pinRadius(p) - 4]} opacity={1} className="ui-map-tip">
              {p.name}
            </Tooltip>
          </CircleMarker>
        ))}
    </>
  );
}

/**
 * Moves the map to follow the dot. A drag or a pin tap stops it.
 * Then a "Back to me" button shows: it moves the map to the dot and starts following again.
 */
function FollowDot({ position }: { position: GeoPoint | null }) {
  const map = useMap();
  const [following, setFollowing] = useState(true);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const stop = () => setFollowing(false);
    // A drag or a pin tap means the member looks elsewhere: stop moving the map to the dot.
    map.on("dragstart", stop);
    map.on(PIN_SELECT, stop);
    return () => {
      map.off("dragstart", stop);
      map.off(PIN_SELECT, stop);
    };
  }, [map]);

  useEffect(() => {
    if (position && following) {
      map.panTo([position.lat, position.lng], { animate: true });
    }
  }, [map, position, following]);

  // A tap on the button must not also tap or drag the map under it.
  useEffect(() => {
    if (button.current) {
      L.DomEvent.disableClickPropagation(button.current);
      L.DomEvent.disableScrollPropagation(button.current);
    }
  }, [following, position === null]);

  if (following || !position) return null;

  return (
    <button ref={button} type="button" className="member-map__back" onClick={() => setFollowing(true)}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="3.5" fill="currentColor" />
        <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      Back to me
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

export function MapView({ position, places = [], height = 280, onSelectPlace }: MapViewProps) {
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
      {/* Visible pins. They take no taps: the tap areas below do. */}
      {places.map((p) => (
        <CircleMarker
          key={p.id}
          center={[p.lat, p.lng]}
          radius={pinRadius(p)}
          pathOptions={{
            color: p.top ? c.text : c.bg,
            fillColor: p.closed ? c.closed : c.accent,
            weight: 2,
            opacity: 1,
            fillOpacity: 1,
            interactive: false,
          }}
        />
      ))}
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
      <FollowDot position={position} />
    </MapContainer>
  );
}
