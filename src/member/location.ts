// One position stream for the member app.
// Live GPS and demo replay both call onPosition(). Ranking, nudges, visits and
// the recorder only subscribe to it. So a replay gives the same result as a live walk.
// Positions stay on the phone. Never send them to the server.

/** live: GPS. replay: demo mode. manual: the member picked a spot because location is off. */
export type PositionSource = "live" | "replay" | "manual";

export interface GeoPoint {
  lat: number;
  lng: number;
  /** Accuracy radius in metres, as the browser reports it. */
  accuracy: number;
  /** Milliseconds since 1970 (Date.now() style). */
  timestamp: number;
  source: PositionSource;
}

export type LocationErrorKind = "unsupported" | "insecure" | "denied" | "unavailable" | "timeout";

export interface LocationError {
  kind: LocationErrorKind;
  message: string;
}

type Listener = (point: GeoPoint) => void;

const listeners = new Set<Listener>();

/** The single entry point for every position. */
export function onPosition(point: GeoPoint): void {
  for (const listener of listeners) listener(point);
}

/** Returns a function that removes the listener. */
export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// ---------- Walk start ----------
// A walk is one live session or one replay. Listeners reset walk state, for example
// the position history and the "one nudge for each place in each walk" list.
// So a replay after a live walk gives the same pop-ups as the live walk.

const walkListeners = new Set<() => void>();

export function startWalk(): void {
  for (const listener of walkListeners) listener();
}

export function onWalkStart(listener: () => void): () => void {
  walkListeners.add(listener);
  return () => {
    walkListeners.delete(listener);
  };
}

/**
 * Sets the position by hand, when location is off or not available.
 * It starts a new walk, so there is no walking direction and no nudge.
 */
export function setManualPosition(lat: number, lng: number, now = Date.now()): void {
  startWalk();
  onPosition({ lat, lng, accuracy: 0, timestamp: now, source: "manual" });
}

/** Converts a browser position to a GeoPoint. */
export function toGeoPoint(pos: GeolocationPosition, source: PositionSource = "live"): GeoPoint {
  return {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracy: pos.coords.accuracy,
    timestamp: pos.timestamp,
    source,
  };
}

/** Maps a browser error code to our error kind. */
export function toLocationError(err: GeolocationPositionError): LocationError {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return { kind: "denied", message: "Location permission was denied." };
    case err.TIMEOUT:
      return { kind: "timeout", message: "The phone took too long to find your location." };
    default:
      return { kind: "unavailable", message: "Your location is not available right now." };
  }
}

const WATCH_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 0,
  timeout: 20_000,
};

/**
 * Starts live GPS. Call this only from a tap handler: Safari ignores a
 * permission prompt that a tap did not start.
 * Returns a function that stops the watch.
 */
export function startLiveLocation(onError: (error: LocationError) => void): () => void {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    onError({ kind: "insecure", message: "Location needs HTTPS. Open the Netlify URL." });
    return () => {};
  }
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    onError({ kind: "unsupported", message: "This browser cannot share location." });
    return () => {};
  }

  const id = navigator.geolocation.watchPosition(
    (pos) => onPosition(toGeoPoint(pos)),
    (err) => onError(toLocationError(err)),
    WATCH_OPTIONS,
  );
  return () => navigator.geolocation.clearWatch(id);
}
