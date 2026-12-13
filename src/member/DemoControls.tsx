import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button } from "../ui/components";
import { TEXT_DWELL_MS, TEXT_RADIUS_METRES, reasonText } from "./nudges";
import { clearRoute, downloadRoute, loadRoute, parseRouteFile, saveRoute, startRecorder } from "./recorder";
import { startReplay, type ReplayHandle, type ReplaySpeed } from "./replay";
import type { ServerReply, TextCheck } from "./useNudges";
import "./member.css";

interface DemoControlsProps {
  /** Stops live GPS, so live and replayed points do not mix. */
  onStopLive: () => void;
  /** Last replies from POST /api/event, newest first. */
  replies: readonly ServerReply[];
  textCheck: TextCheck | null;
}

const TEXT_DWELL_S = TEXT_DWELL_MS / 1000;

function textCheckLine(t: TextCheck | null): string {
  if (!t) return `Text check: no partner within ${TEXT_RADIUS_METRES} m.`;
  if (t.sent) return `Text check: ${t.placeName}, already sent to the server in this walk.`;
  return `Text check: near ${t.placeName} for ${Math.min(t.seconds, TEXT_DWELL_S)} of ${TEXT_DWELL_S} s.`;
}

/** Record, export, import and replay a walk. Collapsed by default under "Demo mode". */
export function DemoControls({ onStopLive, replies, textCheck }: DemoControlsProps) {
  const [count, setCount] = useState(0);
  const [progress, setProgress] = useState<{ sent: number; total: number; speed: ReplaySpeed } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const replay = useRef<ReplayHandle | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Record every live position while the app is open.
  useEffect(() => startRecorder(setCount), []);
  useEffect(() => () => replay.current?.stop(), []);

  const play = (speed: ReplaySpeed) => {
    const points = loadRoute();
    if (points.length === 0) {
      setMessage("No route yet. Walk with location on, or import a route file.");
      return;
    }
    onStopLive();
    replay.current?.stop();
    setMessage(null);
    replay.current = startReplay(points, speed, {
      onProgress: (sent, total) => setProgress({ sent, total, speed }),
      onDone: () => {
        replay.current = null;
        setProgress(null);
        setMessage("Replay finished.");
      },
    });
  };

  const stop = () => {
    replay.current?.stop();
    replay.current = null;
    setProgress(null);
  };

  const onImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const points = parseRouteFile(await file.text());
      if (count > 0 && !window.confirm(`Replace the ${count} recorded points with this file?`)) return;
      saveRoute(points);
      setCount(points.length);
      setMessage(`Imported ${points.length} points.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not read this file.");
    }
  };

  const onClear = () => {
    if (!window.confirm(`Delete the ${count} recorded points from this phone? Export first to keep them.`)) return;
    stop();
    clearRoute();
    setCount(0);
    setMessage("Route deleted.");
  };

  return (
    <details className="member-demo">
      <summary className="member-demo__summary">Demo mode</summary>
      <div className="member-demo__body">
        <p className="member__status" aria-live="polite">
          {progress
            ? `Replaying at ${progress.speed}x: point ${progress.sent} of ${progress.total}`
            : `Recorded on this phone: ${count} points`}
        </p>
        {message && <p className="member__message">{message}</p>}

        {progress ? (
          <Button block variant="secondary" onClick={stop}>
            Stop replay
          </Button>
        ) : (
          <div className="member-demo__row">
            <Button block onClick={() => play(1)}>
              Replay 1x
            </Button>
            <Button block onClick={() => play(2)}>
              Replay 2x
            </Button>
          </div>
        )}

        <div className="member-demo__row">
          <Button block variant="secondary" disabled={count === 0} onClick={() => downloadRoute(loadRoute())}>
            Export route
          </Button>
          <Button block variant="secondary" onClick={() => fileInput.current?.click()}>
            Import route
          </Button>
        </div>
        <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={onImport} />

        <Button block variant="ghost" disabled={count === 0} onClick={onClear}>
          Delete recorded route
        </Button>

        <p className="member__status" aria-live="polite">
          {textCheckLine(textCheck)}
        </p>
        <p className="member__status">Server replies (newest first):</p>
        {replies.length === 0 ? (
          <p className="member__status">None yet in this session.</p>
        ) : (
          <ul className="member-demo__replies">
            {replies.map((r, i) => (
              <li key={`${r.at}-${i}`} className="member__status">
                {new Date(r.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })}{" "}
                {r.placeName} ({r.kind === "visited" ? "visit" : "near"}): {reasonText(r.reason)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
