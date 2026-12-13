// Shared presentational components. Props in, callbacks out. No data fetching.
// Styles: src/ui/ui.css. Tokens: src/styles/tokens.css.

import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { formatRate, formatUsd, formatWalk } from "./format";
import { estimateBiltPoints, formatPoints } from "./points";
import "./ui.css";

// ---------- Button ----------

export type ButtonVariant = "primary" | "secondary" | "ghost";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** Fill the width of the parent. */
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", block = false, className, type = "button", ...rest },
  ref,
) {
  const classes = ["ui-button", `ui-button--${variant}`, block && "ui-button--block", className]
    .filter(Boolean)
    .join(" ");
  return <button ref={ref} type={type} className={classes} {...rest} />;
});

// ---------- Card ----------

export interface CardProps {
  children: ReactNode;
  /** Muted look, for example for a closed place. */
  muted?: boolean;
  className?: string;
  as?: "section" | "article" | "div" | "li";
}

export function Card({ children, muted = false, className, as: Tag = "div" }: CardProps) {
  const classes = ["ui-card", muted && "ui-card--muted", className].filter(Boolean).join(" ");
  return <Tag className={classes}>{children}</Tag>;
}

// ---------- Badge ----------

export type BadgeTone = "neutral" | "success" | "warning" | "error" | "info";

export interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  /** Longer text for screen readers and the hover title. */
  title?: string;
}

export function Badge({ tone = "neutral", children, title }: BadgeProps) {
  return (
    <span className={`ui-badge ui-badge--${tone}`} title={title}>
      {children}
    </span>
  );
}

/** Shown when a reward is not confirmed by Bilt. */
export function EstimatedBadge() {
  return (
    <Badge title="Not confirmed by Bilt. The value is our estimate.">
      Estimated
    </Badge>
  );
}

/** Shown on every record that comes from simulated data. */
export function SimulatedBadge() {
  return (
    <Badge title="Demo data. Not a real Bilt member, visit or offer.">
      Simulated
    </Badge>
  );
}

// ---------- Toggle ----------

export interface ToggleProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function Toggle({ label, description, checked, onChange, disabled = false }: ToggleProps) {
  const labelId = useId();
  const descId = useId();
  return (
    <div className="ui-toggle">
      <div className="ui-toggle__text">
        <span id={labelId} className="ui-toggle__label">
          {label}
        </span>
        {description && (
          <span id={descId} className="ui-toggle__desc">
            {description}
          </span>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={description ? descId : undefined}
        disabled={disabled}
        className="ui-toggle__switch"
        onClick={() => onChange(!checked)}
      >
        <span className="ui-toggle__thumb" aria-hidden="true" />
      </button>
    </div>
  );
}

// ---------- Skeleton ----------

export interface SkeletonProps {
  /** CSS width, for example "60%". */
  width?: string;
  height?: string;
}

export function Skeleton({ width = "100%", height = "1em" }: SkeletonProps) {
  return <span className="ui-skeleton" style={{ width, height }} aria-hidden="true" />;
}

/** Loading state for the nearby list. Never show a blank screen. */
export function PlaceListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <ul className="ui-place-list" aria-busy="true" aria-label="Loading places near you">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i}>
          <Card>
            <div className="ui-place__top">
              <Skeleton width="55%" height="22px" />
              <Skeleton width="56px" height="28px" />
            </div>
            <Skeleton width="40%" />
            <Skeleton width="70%" />
          </Card>
        </li>
      ))}
    </ul>
  );
}

// ---------- PlaceCard ----------

/**
 * What a place is worth to this member right now.
 * The member app computes this from PlaceWithRewards, the linked cards and the position.
 */
export interface PlaceCardData {
  id: string;
  name: string;
  cuisine: string | null;
  /** Null when the hours are unknown. */
  openNow: boolean | null;
  distanceM: number;
  /** Total estimated value of a visit, in cents. Used to rank places. The card does not show it. */
  valueCents: number;
  /** Bilt points a visit earns. If not set, the card estimates it from the cuisine and the rate. */
  biltPoints?: number;
  /** Null when the place is not a Bilt partner. */
  biltPointsRate: number | null;
  perk: string | null;
  bestCard: { name: string; rate: number } | null;
  offer: { text: string; valueCents: number; usedUp: boolean } | null;
  /** False: the reward is not confirmed and the card shows "Estimated". */
  confirmed: boolean;
  simulated: boolean;
}

export interface PlaceCardProps {
  place: PlaceCardData;
  /** Compact: one row for the nearby list. Full: the place card with actions. */
  compact?: boolean;
  onSelect?: (id: string) => void;
  onTakeMeThere?: (id: string) => void;
  onNotToday?: (id: string) => void;
}

/** Bilt points for this place: the given number, or an estimate. */
export function placePoints(place: PlaceCardData): number {
  return place.biltPoints ?? estimateBiltPoints(place.cuisine, place.biltPointsRate);
}

/**
 * The one extra that is not Bilt points, for the compact row: the offer, else the perk.
 * The best card is the same on most rows, so only the full card shows it.
 */
export function placeExtra(place: PlaceCardData): string | null {
  if (place.offer && !place.offer.usedUp) return place.offer.text;
  return place.perk;
}

function hasOtherRewards(place: PlaceCardData): boolean {
  return placeExtra(place) !== null || (place.bestCard !== null && place.bestCard.rate > 0);
}

export function PlaceCard({ place, compact = false, onSelect, onTakeMeThere, onNotToday }: PlaceCardProps) {
  const closed = place.openNow === false;
  const titleId = useId();
  // The badge shows the Bilt multiplier stored for the place (bilt_points_rate), for example "3x".
  // placePoints() stays for a points count, if the team wants it back.
  const rate = place.biltPointsRate ?? 0;
  const extra = placeExtra(place);

  const header = (
    <div className="ui-place__top">
      <h3 id={titleId} className="ui-place__name">
        {place.name}
      </h3>
      {rate > 0 ? (
        <div className="ui-place__value" aria-label={`${formatRate(rate)} Bilt points`}>
          <span className="ui-place__value-amount">{formatRate(rate)}</span>
          <span className="ui-place__value-label">Bilt points</span>
        </div>
      ) : (
        <div className="ui-place__value ui-place__value--none">
          <span className="ui-place__value-label">{hasOtherRewards(place) ? "No Bilt points" : "No rewards"}</span>
        </div>
      )}
    </div>
  );

  const meta = (
    <p className="ui-place__meta">
      {[place.cuisine, formatWalk(place.distanceM)].filter(Boolean).join(" · ")}
      {" · "}
      {place.openNow === null ? (
        <span>Hours unknown</span>
      ) : closed ? (
        <span className="ui-place__closed">Closed</span>
      ) : (
        <span>Open now</span>
      )}
    </p>
  );

  const badges = (!place.confirmed || place.simulated) && (
    <div className="ui-place__badges">
      {!place.confirmed && <EstimatedBadge />}
      {place.simulated && <SimulatedBadge />}
    </div>
  );

  if (compact) {
    const body = (
      <>
        {header}
        {meta}
        {extra && <p className="ui-place__offer-line">+ {extra}</p>}
        {badges}
      </>
    );
    return (
      <Card as="article" muted={closed} className="ui-place ui-place--compact">
        {onSelect ? (
          <button type="button" className="ui-place__hit" aria-labelledby={titleId} onClick={() => onSelect(place.id)}>
            {body}
          </button>
        ) : (
          body
        )}
      </Card>
    );
  }

  return (
    <Card as="article" muted={closed} className="ui-place">
      {header}
      {meta}
      <dl className="ui-place__rewards">
        <div>
          <dt>Bilt points</dt>
          <dd>{place.biltPointsRate === null ? "Not a partner" : `${formatRate(place.biltPointsRate)} on dining`}</dd>
        </div>
        <div>
          <dt>Best card</dt>
          <dd>{place.bestCard ? `${place.bestCard.name} (${formatRate(place.bestCard.rate)})` : "Any linked card"}</dd>
        </div>
        {place.perk && (
          <div>
            <dt>Free perk</dt>
            <dd>{place.perk}</dd>
          </div>
        )}
      </dl>
      {place.offer &&
        (place.offer.usedUp ? (
          <p className="ui-place__offer ui-place__offer--used">Offer used up: {place.offer.text}</p>
        ) : (
          <p className="ui-place__offer">
            <span className="ui-place__offer-label">Your offer</span>
            {place.offer.text}
          </p>
        ))}
      {badges}
      {(onTakeMeThere || onNotToday) && (
        <div className="ui-place__actions">
          {onTakeMeThere && (
            <Button block onClick={() => onTakeMeThere(place.id)}>
              Take me there
            </Button>
          )}
          {onNotToday && (
            <Button block variant="secondary" onClick={() => onNotToday(place.id)}>
              Not today
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

// ---------- NudgePopup ----------

export interface NudgePopupProps {
  open: boolean;
  placeName: string;
  /** One short line with the reason, for example "3x Bilt points plus a free dessert until 5pm". */
  message: string;
  /**
   * Bilt points a visit earns. The title then reads "+75 Bilt points".
   * If not set, the title falls back to the old dollar text, until the member app passes points.
   */
  points?: number;
  /** Old dollar value. Only used when `points` is not set. */
  valueCents?: number;
  /** For example "2 min ahead". */
  whereText: string;
  onShowMe: () => void;
  onNotNow: () => void;
  onDontAskHere: () => void;
}

/** One short nudge for a place ahead. A bottom sheet that does not block the map. */
export function NudgePopup({
  open,
  placeName,
  message,
  points,
  valueCents = 0,
  whereText,
  onShowMe,
  onNotNow,
  onDontAskHere,
}: NudgePopupProps) {
  const titleId = useId();
  const firstButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    firstButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onNotNow();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onNotNow]);

  if (!open) return null;

  return (
    <div className="ui-nudge" role="dialog" aria-modal="false" aria-labelledby={titleId}>
      <p className="ui-nudge__where">{whereText}</p>
      <h2 id={titleId} className="ui-nudge__title">
        {points === undefined ? (
          <>
            {placeName}: about <span className="ui-nudge__value">{formatUsd(valueCents)}</span> back
          </>
        ) : points > 0 ? (
          <>
            {placeName}: <span className="ui-nudge__value">+{formatPoints(points)}</span> Bilt points
          </>
        ) : (
          <>{placeName}: rewards for you</>
        )}
      </h2>
      <p className="ui-nudge__message">{message}</p>
      <div className="ui-nudge__actions">
        <Button ref={firstButton} block onClick={onShowMe}>
          Show me
        </Button>
        <Button block variant="secondary" onClick={onNotNow}>
          Not now
        </Button>
        <Button block variant="ghost" onClick={onDontAskHere}>
          Don&apos;t ask here
        </Button>
      </div>
    </div>
  );
}
