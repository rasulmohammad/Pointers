// Empty, error and low-confidence states from docs/DESIGN.md ("States we design for").
// Presentational only: props in, callbacks out.

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "./components";
import { formatWalk } from "./format";

// ---------- Generic state box ----------

export interface StateBoxProps {
  tone?: "neutral" | "warning" | "error";
  title: string;
  children?: ReactNode;
  /** Use "alert" only for errors that need attention now. */
  role?: "status" | "alert";
}

export function StateBox({ tone = "neutral", title, children, role = "status" }: StateBoxProps) {
  const cls = tone === "neutral" ? "ui-state" : `ui-state ui-state--${tone}`;
  return (
    <div className={cls} role={role}>
      <p className="ui-state__title">{title}</p>
      {children}
    </div>
  );
}

// ---------- Nothing nearby ----------

export function NothingNearby({ onShowClosed }: { onShowClosed?: () => void }) {
  return (
    <StateBox title="Nothing worth stopping for right now.">
      <p className="ui-state__body">Enjoy the walk. We tell you when something good is ahead.</p>
      {onShowClosed && (
        <div className="ui-state__actions">
          <Button variant="secondary" block onClick={onShowClosed}>
            Show closed places too
          </Button>
        </div>
      )}
    </StateBox>
  );
}

// ---------- Load error ----------

export function LoadError({ message, onRetry }: { message?: string; onRetry: () => void }) {
  return (
    <StateBox tone="error" title="We could not load places." role="alert">
      <p className="ui-state__body">{message ?? "Check your connection and try again."}</p>
      <div className="ui-state__actions">
        <Button variant="secondary" block onClick={onRetry}>
          Try again
        </Button>
      </div>
    </StateBox>
  );
}

// ---------- Location denied or unavailable ----------

export interface LocationFallbackProps {
  /** denied: the member said no. unavailable: the phone could not get a position. */
  reason: "denied" | "unavailable";
  onSearch: (query: string) => void;
  /** Shown only for "unavailable". The browser does not ask again after a "no". */
  onRetry?: () => void;
  /** Quick picks, for example ["Chelsea Market", "Bleecker St"]. */
  suggestions?: string[];
}

export function LocationFallback({ reason, onSearch, onRetry, suggestions = [] }: LocationFallbackProps) {
  const [query, setQuery] = useState("");
  const inputId = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (query.trim()) onSearch(query.trim());
  };

  return (
    <StateBox
      tone="warning"
      title={reason === "denied" ? "Location is off." : "We could not find your location."}
    >
      <p className="ui-state__body">
        {reason === "denied"
          ? "That is fine. Search for a street or a place, and we show rewards near it."
          : "This happens indoors and between tall buildings. Search for a street, or try again outside."}
      </p>
      <form className="ui-search" role="search" onSubmit={submit}>
        <label htmlFor={inputId} className="ui-sr">
          Street or place
        </label>
        <input
          id={inputId}
          className="ui-search__input"
          type="search"
          enterKeyHint="search"
          placeholder="Street or place"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Button type="submit">Search</Button>
      </form>
      {suggestions.length > 0 && (
        <div className="ui-chips" aria-label="Quick picks">
          {suggestions.map((s) => (
            <button key={s} type="button" className="ui-chip" onClick={() => onSearch(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      {reason === "unavailable" && onRetry && (
        <div className="ui-state__actions">
          <Button variant="ghost" block onClick={onRetry}>
            Try location again
          </Button>
        </div>
      )}
    </StateBox>
  );
}

// ---------- Low GPS confidence ----------

export interface WhichPlaceOption {
  id: string;
  name: string;
  distanceM: number;
}

export interface WhichPlaceProps {
  /** The top 2 or 3 places. More than 3 is cut. */
  options: WhichPlaceOption[];
  onPick: (id: string) => void;
  onNeither: () => void;
}

/** "Are you at Ruby's or Joe's?" Shown when GPS accuracy is worse than about 30 m. */
export function whichPlaceQuestion(names: string[]): string {
  if (names.length === 0) return "Where are you?";
  if (names.length === 1) return `Are you at ${names[0]}?`;
  return `Are you at ${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}?`;
}

export function WhichPlace({ options, onPick, onNeither }: WhichPlaceProps) {
  const shown = options.slice(0, 3);
  return (
    <StateBox title={whichPlaceQuestion(shown.map((o) => o.name))}>
      <p className="ui-state__body">GPS is not sure between these. Tap the one you are at.</p>
      <div className="ui-state__actions">
        {shown.map((o) => (
          <button key={o.id} type="button" className="ui-choice" onClick={() => onPick(o.id)}>
            <span>{o.name}</span>
            <span className="ui-choice__meta">{formatWalk(o.distanceM)}</span>
          </button>
        ))}
        <Button variant="ghost" block onClick={onNeither}>
          None of these
        </Button>
      </div>
    </StateBox>
  );
}
