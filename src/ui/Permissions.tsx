// Onboarding permission screens: location ask and phone opt-in. Presentational only.
// The parent starts geolocation inside onAllow, so the browser prompt comes from the tap.

import { useId, useState, type FormEvent } from "react";
import { Button } from "./components";
import { normalizeUsPhone } from "./setup-logic";
import "./permissions.css";

export interface LocationAskProps {
  onAllow: () => void;
  onNotNow: () => void;
}

export function LocationAsk({ onAllow, onNotNow }: LocationAskProps) {
  return (
    <div className="permissions permissions--location">
      <div className="permissions__center">
        <div className="permissions__pin" aria-hidden="true">
          <span className="permissions__dot" />
        </div>
        <h1 className="permissions__title">Pointers needs your location to offer you maximum rewards</h1>
        <p className="permissions__muted">Only while the app is open.</p>
        <Button className="permissions__allow" onClick={onAllow}>
          Allow
        </Button>
      </div>
      <div className="permissions__bottom">
        <button type="button" className="permissions__quiet" onClick={onNotNow}>
          Not now
        </button>
      </div>
    </div>
  );
}

/** Returns E.164 or an error message for the phone opt-in form. */
export function checkPhoneOptIn(input: string): { ok: true; phone: string } | { ok: false; error: string } {
  if (input.trim() === "") return { ok: false, error: "Add a phone number, or choose Don't opt in." };
  const phone = normalizeUsPhone(input);
  if (!phone) return { ok: false, error: "Enter a 10-digit US phone number, for example 212 555 0123." };
  return { ok: true, phone };
}

export interface PhoneOptInProps {
  onSubmit: (phoneE164: string) => void;
  onDecline: () => void;
  busy?: boolean;
}

export function PhoneOptIn({ onSubmit, onDecline, busy = false }: PhoneOptInProps) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const helpId = useId();
  const errorId = useId();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const check = checkPhoneOptIn(value);
    if (!check.ok) {
      setError(check.error);
      document.getElementById(inputId)?.focus();
      return;
    }
    setError(null);
    onSubmit(check.phone);
  };

  return (
    <div className="permissions">
      <form className="permissions__form" onSubmit={submit} noValidate>
        <div className="permissions__top">
          <span className="permissions__badge">Live rewards</span>
          <h1 className="permissions__title">Type in your phone number to receive live rewards.</h1>
          <p className="permissions__muted">
            We text you when a place worth a stop is ahead. Up to 3 a day. Reply STOP to end.
          </p>
          <div className="permissions__field">
            <label htmlFor={inputId} className="permissions__label">
              Phone number
            </label>
            <input
              id={inputId}
              className="permissions__input"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="212 555 0123"
              value={value}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${errorId} ${helpId}` : helpId}
              onChange={(e) => setValue(e.target.value)}
            />
            {error && (
              <p id={errorId} className="permissions__error" role="alert">
                {error}
              </p>
            )}
            <p id={helpId} className="permissions__caption">
              US numbers only.
            </p>
          </div>
        </div>
        <div className="permissions__bottom permissions__bottom--stack">
          <Button type="submit" block disabled={busy}>
            Turn on live rewards
          </Button>
          <button type="button" className="permissions__quiet" onClick={onDecline} disabled={busy}>
            Don&apos;t opt in (opting out means you will not be able to use the live rewards feature)
          </button>
        </div>
      </form>
    </div>
  );
}
