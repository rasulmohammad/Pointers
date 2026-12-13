import type { StyleSpecification } from "maplibre-gl";

/**
 * The member map style. Vector tiles from OpenFreeMap (no key, no account).
 * Only what helps a person walk: land, water, parks, buildings, streets and street names.
 * No shop, transit or road-shield icons, so our pins are the only marks on the map.
 * The tile source sends its own credit line (OpenFreeMap, OpenMapTiles, OpenStreetMap).
 */

export const MAP_TILES_URL = "https://tiles.openfreemap.org/planet";
export const MAP_GLYPHS_URL = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";

export interface MapStyleColors {
  /** Streets. */
  street: string;
  /** Land between streets. */
  land: string;
  /** Building shapes. */
  building: string;
  /** Building edges and street edges. */
  edge: string;
  /** Parks. */
  park: string;
  /** Water. */
  water: string;
  /** Street names and place names. */
  label: string;
  /** The halo around labels. */
  halo: string;
}

/** Defaults match src/styles/tokens.css. MapView reads the live tokens. */
export const DEFAULT_MAP_COLORS: MapStyleColors = {
  street: "#ffffff",
  land: "#f4f4f2",
  building: "#e9e9e6",
  edge: "#e6e6e3",
  park: "#e9ede6",
  water: "#dfe3e6",
  label: "#555555",
  halo: "#ffffff",
};

const LINE = ["match", ["geometry-type"], ["LineString", "MultiLineString"], true, false] as const;
const POLYGON = ["match", ["geometry-type"], ["Polygon", "MultiPolygon"], true, false] as const;
const NAME = ["coalesce", ["get", "name:latin"], ["get", "name_en"], ["get", "name"]] as const;
const FONT = ["Noto Sans Regular"];

const MINOR = ["minor", "service", "track"];
const MAJOR = ["primary", "secondary", "tertiary", "trunk", "motorway"];

/** Line width that grows with zoom: [zoom, px] pairs. */
function width(...stops: [number, number][]) {
  return ["interpolate", ["exponential", 1.5], ["zoom"], ...stops.flat()];
}

function roadClass(classes: string[]) {
  return ["all", LINE, ["match", ["get", "class"], classes, true, false], ["!=", ["get", "brunnel"], "tunnel"]];
}

export function buildMapStyle(c: MapStyleColors = DEFAULT_MAP_COLORS): StyleSpecification {
  const style = {
    version: 8,
    name: "Pointers mono",
    glyphs: MAP_GLYPHS_URL,
    sources: {
      openmaptiles: { type: "vector", url: MAP_TILES_URL },
    },
    layers: [
      { id: "land", type: "background", paint: { "background-color": c.land } },
      { id: "park", type: "fill", source: "openmaptiles", "source-layer": "park", filter: POLYGON, paint: { "fill-color": c.park } },
      {
        id: "grass",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: ["match", ["get", "class"], ["grass", "wood"], true, false],
        paint: { "fill-color": c.park },
      },
      {
        id: "water",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "water",
        filter: ["all", POLYGON, ["!=", ["get", "brunnel"], "tunnel"]],
        paint: { "fill-color": c.water },
      },
      {
        id: "building",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 14,
        paint: { "fill-color": c.building, "fill-outline-color": c.edge },
      },
      {
        id: "path",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 15,
        filter: roadClass(["path"]),
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": c.street, "line-width": width([15, 1], [19, 3]) },
      },
      {
        id: "street-edge",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: roadClass([...MINOR, ...MAJOR]),
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": c.edge, "line-width": width([12, 1], [15, 5], [19, 28]) },
      },
      {
        id: "street-minor",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: roadClass(MINOR),
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": c.street, "line-width": width([12, 0.5], [15, 3], [19, 22]) },
      },
      {
        id: "street-major",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: roadClass(MAJOR),
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": c.street, "line-width": width([12, 1], [15, 4], [19, 26]) },
      },
      {
        id: "street-name",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "transportation_name",
        minzoom: 15,
        filter: ["all", LINE, ["match", ["get", "class"], [...MINOR, ...MAJOR], true, false]],
        layout: {
          "symbol-placement": "line",
          "text-field": NAME,
          "text-font": FONT,
          "text-size": ["interpolate", ["linear"], ["zoom"], 15, 10, 18, 13],
          "text-letter-spacing": 0.02,
        },
        paint: { "text-color": c.label, "text-halo-color": c.halo, "text-halo-width": 1.5 },
      },
      {
        id: "area-name",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        maxzoom: 15,
        filter: ["match", ["get", "class"], ["neighbourhood", "suburb", "quarter"], true, false],
        layout: {
          "text-field": NAME,
          "text-font": FONT,
          "text-size": 12,
          "text-transform": "uppercase",
          "text-letter-spacing": 0.08,
          "text-max-width": 8,
        },
        paint: { "text-color": c.label, "text-halo-color": c.halo, "text-halo-width": 1.5 },
      },
    ],
  };
  return style as StyleSpecification;
}
