import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import { Circle, CircleMarker, MapContainer, TileLayer, useMap } from "react-leaflet";
import type { GeoPoint } from "./location";

// Chelsea Market. The map starts here before the first position arrives.
const START_CENTER: [number, number] = [40.7424, -74.0061];
const START_ZOOM = 17;

interface MapViewProps {
  position: GeoPoint | null;
  height?: number;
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

export function MapView({ position, height = 320 }: MapViewProps) {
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
      {position && (
        <>
          <Circle
            center={[position.lat, position.lng]}
            radius={position.accuracy}
            pathOptions={{ color: "#1a73e8", weight: 1, fillOpacity: 0.12 }}
          />
          <CircleMarker
            center={[position.lat, position.lng]}
            radius={8}
            pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#1a73e8", fillOpacity: 1 }}
          />
        </>
      )}
      <FollowDot position={position} />
    </MapContainer>
  );
}
