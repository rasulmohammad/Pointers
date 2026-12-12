// Demo mode, part 1: record every live position with its timestamp, on the phone only.
// The route never goes to the server. Export gives a JSON file to keep or move to another device.

import { subscribe, type GeoPoint } from "./location";

const KEY = "pointers.member.route.v1";

// About 4 hours at one position each 3 seconds. Older points drop first.
export const MAX_POINTS = 5000;

export interface RoutePoint {
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: number;
}

export interface RouteFile {
  version: 1;
  exported_at: string;
  points: RoutePoint[];
}

type RouteStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function toRoutePoint(p: GeoPoint): RoutePoint {
  return { lat: p.lat, lng: p.lng, accuracy: p.accuracy, timestamp: p.timestamp };
}

function isRoutePoint(x: unknown): x is RoutePoint {
  if (typeof x !== "object" || x === null) return false;
  const p = x as Record<string, unknown>;
  return ["lat", "lng", "accuracy", "timestamp"].every((k) => typeof p[k] === "number" && Number.isFinite(p[k]));
}

export function loadRoute(storage: Pick<Storage, "getItem"> = localStorage): RoutePoint[] {
  try {
    const parsed = JSON.parse(storage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter(isRoutePoint) : [];
  } catch {
    return [];
  }
}

export function saveRoute(points: readonly RoutePoint[], storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(KEY, JSON.stringify(points.slice(-MAX_POINTS)));
}

export function clearRoute(storage: Pick<Storage, "removeItem"> = localStorage): void {
  storage.removeItem(KEY);
}

/**
 * Records live points only. Replayed points are not recorded again.
 * onChange gets the number of stored points. Returns a function that stops recording.
 */
export function startRecorder(onChange?: (count: number) => void, storage: RouteStorage = localStorage): () => void {
  let points = loadRoute(storage);
  onChange?.(points.length);
  return subscribe((p) => {
    if (p.source !== "live") return;
    points = [...points, toRoutePoint(p)].slice(-MAX_POINTS);
    try {
      saveRoute(points, storage);
    } catch (err) {
      // Storage full: keep the points in memory so the walk still works.
      console.warn("Could not save the route to localStorage", err);
    }
    onChange?.(points.length);
  });
}

export function toRouteFile(points: readonly RoutePoint[], now = new Date()): RouteFile {
  return { version: 1, exported_at: now.toISOString(), points: [...points] };
}

/** Parses an exported file. Throws with a short message when the file is not a route. */
export function parseRouteFile(text: string): RoutePoint[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file is not JSON.");
  }
  const points = (data as Partial<RouteFile> | null)?.points;
  if (!Array.isArray(points) || points.length === 0 || !points.every(isRoutePoint)) {
    throw new Error("This file has no route points.");
  }
  return [...points].sort((a, b) => a.timestamp - b.timestamp);
}

/** Starts a download of the route as JSON. Browser only. */
export function downloadRoute(points: readonly RoutePoint[]): void {
  const file = toRouteFile(points);
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `route-${file.exported_at.slice(0, 16).replace(/[:T]/g, "-")}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
