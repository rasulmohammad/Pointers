// Live rewards settings: turn on location and text messages after onboarding.
// Presentational only: props in, callbacks out. Styles: src/ui/live-rewards.css.

import { useId, useState, type FormEvent } from "react";
import { Button, Card } from "./components";
import { normalizeUsPhone } from "./setup-logic";
import "./live-rewards.css";

// Same shape as src/member/authStore.ts (built in parallel by another worker).
// The wiring step swaps this for an import.
export type LocationChoice = "unasked" | "allowed" | "declined";
export interface LiveRewardsState {
  location: LocationChoice;
  phone: string | null;
  phoneAsked: boolean;
}

export interface LiveRewardsSettingsProps {
  name: string;
  state: LiveRewardsState;
  /** Called directly from the tap, so the parent can start geolocation in the same gesture. */
  onAllowLocation: () => void;
  /** E.164 format, for example "+12125550123". */
  onAddPhone: (phoneE164: string) => void;
  onTurnOffTexts: () => void;
  /** False on the public site: no text messages row and no phone field. */
  textsAvailable?: boolean;
  onBack: () => void;
  onLogOut: () => void;
  /** True when the browser blocks location for this site. */
  locationBlocked?: boolean;
  busy?: boolean;
}

/** "+12125550123" becomes "•••• 0123". */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return `•••• ${digits.slice(-4)}`;
}

export function LiveRewardsSettings({
  name,
  state,
  onAllowLocation,
  onAddPhone,
  onTurnOffTexts,
  onBack,
  onLogOut,
  textsAvailable = true,
  locationBlocked = false,
  busy = false,
}: LiveRewardsSettingsProps) {
  const [adding, setAdding] = useState(false);
  const [phoneInput, setPhoneInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const errorId = useId();

  const locationOn = state.location === "allowed";
  const liveOn = locationOn && (!textsAvailable || Boolean(state.phone));

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (phoneInput.trim() === "") {
      setError("Enter a phone number to get texts.");
      return;
    }
    const phone = normalizeUsPhone(phoneInput);
    if (!phone) {
      setError("Enter a 10-digit US phone number, for example 212 555 0123.");
      return;
    }
    // Keep the form open. It goes away when the parent sets state.phone, so a failed save keeps the input.
    setError(null);
    onAddPhone(phone);
  };

  const cancel = () => {
    setAdding(false);
    setPhoneInput("");
    setError(null);
  };

  const turnOff = () => {
    cancel();
    onTurnOffTexts();
  };

  return (
    <div className="live-rewards">
      <button type="button" className="live-rewards__back" aria-label="Back" onClick={onBack}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <header className="live-rewards__header">
        <h1 className="live-rewards__title">Live rewards</h1>
        <p className="live-rewards__lead">
          {textsAvailable
            ? "Both steps are needed to get texts when a reward is ahead."
            : "Allow location to see rewards near you as you walk."}
        </p>
      </header>

      <Card as="section" className="live-rewards__card">
        <div className="live-rewards__row">
          <div className="live-rewards__text">
            <span className="live-rewards__label">Location</span>
            <span className="live-rewards__caption">{locationOn ? "On" : "Off"}</span>
          </div>
          {!locationOn && (
            <Button className="live-rewards__pill" onClick={onAllowLocation} disabled={busy}>
              Allow
            </Button>
          )}
        </div>

        {textsAvailable && (
          <>
            <hr className="live-rewards__divider" />

            <div className={locationOn ? "live-rewards__row" : "live-rewards__row live-rewards__row--disabled"}>
              <div className="live-rewards__text">
                <span className="live-rewards__label">Text messages</span>
                <span className="live-rewards__caption">
                  {state.phone ? maskPhone(state.phone) : !locationOn ? "Needs location first" : "Off"}
                </span>
              </div>
              {state.phone ? (
                <Button variant="ghost" className="live-rewards__pill" onClick={turnOff} disabled={busy}>
                  Turn off
                </Button>
              ) : !locationOn ? (
                <Button variant="secondary" className="live-rewards__pill" disabled>
                  Add phone
                </Button>
              ) : (
                !adding && (
                  <Button variant="secondary" className="live-rewards__pill" onClick={() => setAdding(true)} disabled={busy}>
                    Add phone
                  </Button>
                )
              )}
            </div>

            {locationOn && !state.phone && adding && (
              <form className="live-rewards__form" onSubmit={save} noValidate>
                <label htmlFor={inputId} className="live-rewards__form-label">
                  Mobile number (US)
                </label>
                <div className="live-rewards__form-row">
                  <input
                    id={inputId}
                    className="live-rewards__input"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="212 555 0123"
                    value={phoneInput}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(e) => setPhoneInput(e.target.value)}
                  />
                  <Button type="submit" disabled={busy}>
                    Save
                  </Button>
                </div>
                <Button variant="ghost" className="live-rewards__cancel" onClick={cancel}>
                  Cancel
                </Button>
                {error && (
                  <p id={errorId} className="live-rewards__error" role="alert">
                    {error}
                  </p>
                )}
              </form>
            )}
          </>
        )}
      </Card>

      {liveOn && (
        <p className="live-rewards__success" role="status">
          Live rewards are on.
        </p>
      )}
      {locationBlocked && !locationOn && (
        <p className="live-rewards__help">
          Your browser blocked location. Open your browser settings for this site and allow it.
        </p>
      )}

      <footer className="live-rewards__footer">
        <p className="live-rewards__caption">Logged in as {name}</p>
        <Button variant="ghost" onClick={onLogOut}>
          Log out
        </Button>
      </footer>
    </div>
  );
}
