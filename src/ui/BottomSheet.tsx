// A sheet at the bottom of the screen, over a full-screen map (like Apple Maps).
// Three stops: peek (only the header shows), half, and full.
// Drag the header to move it. A tap on the handle moves it to the next stop.
// Styles: .ui-sheet in src/ui/ui.css.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export type SheetStop = "peek" | "half" | "full";
export const SHEET_STOPS: readonly SheetStop[] = ["peek", "half", "full"];

/** Height of the peek stop, in px: the handle and the header line. */
export const SHEET_PEEK = 112;
/** Space kept free above the sheet at the full stop, in px (for the Settings button). */
export const SHEET_TOP_GAP = 76;

/** Heights in px for each stop, for a viewport of `vh` px. */
export function sheetHeights(vh: number): Record<SheetStop, number> {
  const full = Math.max(SHEET_PEEK, vh - SHEET_TOP_GAP);
  const half = Math.min(full, Math.max(SHEET_PEEK, Math.round(vh * 0.5)));
  return { peek: SHEET_PEEK, half, full };
}

/**
 * The stop to settle on after a drag.
 * A fast flick (more than 0.5 px/ms) goes to the next stop in that direction.
 * A slow release goes to the nearest stop.
 * @param height sheet height at release, in px
 * @param velocity px per ms, positive when the sheet moves up
 */
export function pickStop(height: number, velocity: number, heights: Record<SheetStop, number>): SheetStop {
  const sorted = [...SHEET_STOPS].sort((a, b) => heights[a] - heights[b]);
  if (Math.abs(velocity) > 0.5) {
    if (velocity > 0) return sorted.find((s) => heights[s] > height + 1) ?? sorted[sorted.length - 1];
    return [...sorted].reverse().find((s) => heights[s] < height - 1) ?? sorted[0];
  }
  return sorted.reduce((best, s) => (Math.abs(heights[s] - height) < Math.abs(heights[best] - height) ? s : best));
}

/**
 * Px of map that the sheet covers, for centering places above it. Uses the stop the sheet moves to,
 * not its height now (which lags). At the full stop only a thin strip of map shows: use the half stop.
 * Safe to call during a server render (no window).
 */
export function sheetInset(stop: SheetStop, vh = typeof window === "undefined" ? 800 : window.innerHeight): number {
  return sheetHeights(vh)[stop === "full" ? "half" : stop];
}

/** The stop a tap on the handle goes to. */
export function nextStop(stop: SheetStop): SheetStop {
  return stop === "peek" ? "half" : stop === "half" ? "full" : "peek";
}

function useViewportHeight(): number {
  const read = () => (typeof window === "undefined" ? 800 : window.visualViewport?.height ?? window.innerHeight);
  const [vh, setVh] = useState(read);
  useEffect(() => {
    const onResize = () => setVh(read());
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, []);
  return vh;
}

export interface BottomSheetProps {
  stop: SheetStop;
  onStopChange: (stop: SheetStop) => void;
  /** Always visible, also at the peek stop. For example "4 places near you". */
  header: ReactNode;
  /** Name for screen readers, for example "Places near you". */
  label: string;
  /** Called with the settled height in px, after each move. The map uses it to center places above the sheet. */
  onHeightChange?: (px: number) => void;
  children: ReactNode;
}

export function BottomSheet({ stop, onStopChange, header, label, onHeightChange, children }: BottomSheetProps) {
  const vh = useViewportHeight();
  const heights = sheetHeights(vh);
  const sheet = useRef<HTMLElement>(null);
  const drag = useRef<{ startY: number; startH: number; lastY: number; lastT: number; v: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  // A drag ends with a click on the handle. This flag makes the handle skip that one click.
  const justDragged = useRef(false);
  const body = useRef<HTMLDivElement>(null);

  // At the peek stop the list is out of view: keep keyboard focus and screen readers out of it.
  useEffect(() => {
    body.current?.toggleAttribute("inert", stop === "peek");
  }, [stop]);

  // The parent gets --sheet-offset, so map controls (return button, credits) can sit above the sheet.
  const setHeight = useCallback((px: number) => {
    const el = sheet.current;
    if (!el) return;
    el.style.height = `${px}px`;
    el.parentElement?.style.setProperty("--sheet-offset", `${px}px`);
  }, []);

  const target = heights[stop];
  useLayoutEffect(() => {
    if (!drag.current) setHeight(target);
  }, [target, setHeight]);
  useEffect(() => {
    onHeightChange?.(target);
  }, [target, onHeightChange]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const h = sheet.current?.getBoundingClientRect().height ?? target;
    drag.current = { startY: e.clientY, startH: h, lastY: e.clientY, lastT: e.timeStamp, v: 0, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = d.startY - e.clientY;
    if (!d.moved && Math.abs(dy) < 6) return; // a tap, not a drag yet
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
    }
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.v = (d.lastY - e.clientY) / dt;
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    setHeight(Math.min(heights.full, Math.max(heights.peek, d.startH + dy)));
  };

  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.moved) return; // a tap: the handle button does the work
    setDragging(false);
    justDragged.current = true;
    setTimeout(() => {
      justDragged.current = false;
    }, 0);
    const h = sheet.current?.getBoundingClientRect().height ?? target;
    const next = pickStop(h, d.v, heights);
    if (next === stop) setHeight(heights[next]);
    else onStopChange(next);
  };

  const expanded = stop !== "peek";
  const handleLabel = stop === "peek" ? "Show list" : stop === "half" ? "Show full list" : "Hide list";

  return (
    <section
      ref={sheet}
      className={`ui-sheet${dragging ? " ui-sheet--dragging" : ""}`}
      aria-label={label}
      data-stop={stop}
    >
      <div
        className="ui-sheet__top"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <button
          type="button"
          className="ui-sheet__handle"
          aria-expanded={expanded}
          aria-label={handleLabel}
          onClick={() => {
            if (!justDragged.current) onStopChange(nextStop(stop));
          }}
        >
          <span className="ui-sheet__grip" aria-hidden="true" />
        </button>
        <div className="ui-sheet__header">{header}</div>
      </div>
      <div ref={body} className="ui-sheet__body">
        {children}
      </div>
    </section>
  );
}
