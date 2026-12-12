import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import { Circle, CircleMarker, MapContainer, TileLayer, useMap } from "react-leaflet";
import type { GeoPoint } from "./location";
import "./member.css";

// Chelsea Market. The map starts here before the first position arrives.
const START_CENTER: [number, number] = [40.7424, -74.0061];
const START_ZOOM = 17;

export interface MapPlace {
  id: string;
  lat: number;
  lng: number;
  /** The best place right now gets a larger pin. */
  top: boolean;
  closed: boolean;
}

interface MapViewProps {
  position: GeoPoint | null;
  places?: readonly MapPlace[];
  height?: number;
  onSelectPlace?: (id: string) => void;
}

/** Moves the map to follow the dot, and stops following when the member drags the map. */
function FollowDot({ position }: { position: GeoPoint | null }) {
  const map = useMap();
  const following = useRef(true);

  useEffect(() => {
    const onDrag = () => {
      following.current = false;
    };
    map.on("dragstart", onDrag);
    return () => {
      map.off("dragstart", onDrag);
    };
  }, [map]);

  useEffect(() => {
    if (position && following.current) {
      map.panTo([position.lat, position.lng], { animate: true });
    }
  }, [map, position]);

  return null;
}

// Leaflet draws SVG attributes, which cannot read CSS variables. Colors come from classes in member.css.
function pinClass(p: MapPlace): string {
  return ["member-pin", p.top && "member-pin--top", p.closed && "member-pin--closed"].filter(Boolean).join(" ");
}

export function MapView({ position, places = [], height = 280, onSelectPlace }: MapViewProps) {
  return (
    <MapContainer
      center={position ? [position.lat, position.lng] : START_CENTER}
      zoom={START_ZOOM}
      style={{ height, width: "100%" }}
      zoomControl={false}
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={19}
      />
      {places.map((p) => (
        <CircleMarker
          key={p.id}
          center={[p.lat, p.lng]}
          radius={p.top ? 11 : 7}
          pathOptions={{ className: pinClass(p), weight: 2, fillOpacity: 1 }}
          eventHandlers={onSelectPlace ? { click: () => onSelectPlace(p.id) } : undefined}
        />
      ))}
      {position && (
        <>
          <Circle
            center={[position.lat, position.lng]}
            radius={position.accuracy}
            pathOptions={{ className: "member-dot-accuracy", weight: 1, fillOpacity: 0.12 }}
          />
          <CircleMarker
            center={[position.lat, position.lng]}
            radius={8}
            pathOptions={{ className: "member-dot", weight: 3, fillOpacity: 1 }}
          />
        </>
      )}
      <FollowDot position={position} />
    </MapContainer>
  );
}
