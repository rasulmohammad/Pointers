import { useCallback, useEffect, useRef, useState } from "react";
import { onWalkStart, startLiveLocation, startWalk, subscribe, type GeoPoint, type LocationError } from "./location";

export type LocationStatus = "idle" | "asking" | "live" | "error";

export interface LiveLocation {
  status: LocationStatus;
  position: GeoPoint | null;
  error: LocationError | null;
  /** Number of positions received since start. Helps to see GPS updates on the walk. */
  updates: number;
  /** Call from a tap, or when the screen opens after the member allowed location. */
  start: () => void;
  stop: () => void;
}

/** Reads the shared position stream. Live GPS starts only when start() runs. */
export function useLiveLocation(): LiveLocation {
  const [status, setStatus] = useState<LocationStatus>("idle");
  const [position, setPosition] = useState<GeoPoint | null>(null);
  const [error, setError] = useState<LocationError | null>(null);
  const [updates, setUpdates] = useState(0);
  const stopRef = useRef<(() => void) | null>(null);

  // Listen to every position, live or replay.
  useEffect(
    () =>
      subscribe((point) => {
        setPosition(point);
        setUpdates((n) => n + 1);
        // Only real GPS makes the status "live". Replay and manual spots keep the status as it is.
        if (point.source === "live") {
          setStatus("live");
          setError(null);
        }
      }),
    [],
  );

  useEffect(() => onWalkStart(() => setUpdates(0)), []);

  const stop = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    setStatus("idle");
  }, []);

  const start = useCallback(() => {
    stopRef.current?.();
    setStatus("asking");
    setError(null);
    startWalk();
    stopRef.current = startLiveLocation((err) => {
      // A timeout does not stop the watch. Keep the last position and keep waiting.
      if (err.kind === "timeout") {
        setError(err);
        return;
      }
      setError(err);
      setStatus("error");
    });
  }, []);

  useEffect(() => () => stopRef.current?.(), []);

  return { status, position, error, updates, start, stop };
}
