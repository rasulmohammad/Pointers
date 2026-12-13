import "maplibre-gl/dist/maplibre-gl.css";
import L from "leaflet";
import "@maplibre/maplibre-gl-leaflet";
import { useEffect } from "react";
import { useMap } from "react-leaflet";
import { buildMapStyle, DEFAULT_MAP_COLORS, type MapStyleColors } from "./mapStyle";

function token(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

/** Map colors from the design tokens, so the map follows src/styles/tokens.css. */
export function mapColorsFromTokens(): MapStyleColors {
  return {
    ...DEFAULT_MAP_COLORS,
    street: token("--color-bg", DEFAULT_MAP_COLORS.street),
    land: token("--color-surface", DEFAULT_MAP_COLORS.land),
    building: token("--color-surface-pressed", DEFAULT_MAP_COLORS.building),
    edge: token("--color-divider", DEFAULT_MAP_COLORS.edge),
    park: token("--color-map-park", DEFAULT_MAP_COLORS.park),
    water: token("--color-map-water", DEFAULT_MAP_COLORS.water),
    label: token("--color-text-muted", DEFAULT_MAP_COLORS.label),
    halo: token("--color-bg", DEFAULT_MAP_COLORS.halo),
  };
}

/**
 * The plain base map, drawn under Leaflet's pins and markers.
 * Use it inside a react-leaflet MapContainer in place of a TileLayer.
 */
export function VectorBaseMap() {
  const map = useMap();

  useEffect(() => {
    const layer = L.maplibreGL({ style: buildMapStyle(mapColorsFromTokens()) });
    layer.addTo(map);
    return () => {
      layer.remove();
    };
  }, [map]);

  return null;
}
