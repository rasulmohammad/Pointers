// Demo mode, part 2: replay a recorded route through the SAME code path as live GPS.
// Each point goes into onPosition() with its original timestamp, so ranking, "open now",
// nudges and visits give the same result as the live walk.

import { onPosition, startWalk } from "./location";
import type { RoutePoint } from "./recorder";

export type ReplaySpeed = 1 | 2;

export interface ReplayHandle {
  stop: () => void;
}

interface Timers {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
}

const browserTimers: Timers = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (id) => globalThis.clearTimeout(id as ReturnType<typeof setTimeout>),
};

/**
 * Plays the points with their original time gaps, divided by speed.
 * Starts a new walk first. onProgress gets (index sent, total). onDone runs after the last point.
 */
export function startReplay(
  points: readonly RoutePoint[],
  speed: ReplaySpeed,
  { onProgress, onDone }: { onProgress?: (sent: number, total: number) => void; onDone?: () => void } = {},
  timers: Timers = browserTimers,
): ReplayHandle {
  let timer: unknown = null;
  let stopped = false;

  startWalk();

  const send = (i: number) => {
    if (stopped) return;
    const p = points[i];
    onPosition({ lat: p.lat, lng: p.lng, accuracy: p.accuracy, timestamp: p.timestamp, source: "replay" });
    onProgress?.(i + 1, points.length);
    if (i + 1 >= points.length) {
      onDone?.();
      return;
    }
    const gap = Math.max(0, points[i + 1].timestamp - p.timestamp) / speed;
    timer = timers.setTimeout(() => send(i + 1), gap);
  };

  if (points.length === 0) onDone?.();
  else send(0);

  return {
    stop: () => {
      stopped = true;
      if (timer !== null) timers.clearTimeout(timer);
    },
  };
}
