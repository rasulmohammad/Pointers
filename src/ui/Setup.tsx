// Member setup screen: linked cards, three opt-ins, optional phone. Presentational only.
// The parent starts geolocation inside onStart, so the permission prompt comes from a tap.

import { useId, useState, type FormEvent } from "react";
import { Button, Toggle } from "./components";
import { checkSetup, initialSetupState, toggleCard, type SetupResult, type SetupState } from "./setup-logic";
import "./setup.css";

export interface SetupCardOption {
  id: string;
  /** Card name only. Never a card number. */
  name: string;
}

export interface SetupProps {
  cards: SetupCardOption[];
  onStart: (result: SetupResult) => void;
  /** Start values, for example when the member comes back to settings. */
  initial?: SetupState;
}

export function Setup({ cards, onStart, initial = initialSetupState }: SetupProps) {
  const [state, setState] = useState<SetupState>(initial);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const phoneId = useId();
  const phoneHelpId = useId();
  const phoneErrorId = useId();

  const setOptIn = (key: keyof SetupState["optIns"]) => (value: boolean) => {
    setState((s) => ({ ...s, optIns: { ...s.optIns, [key]: value } }));
    if (key === "texts" && !value) setPhoneError(null);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const check = checkSetup(state);
    if (!check.ok) {
      setPhoneError(check.phoneError);
      document.getElementById(phoneId)?.focus();
      return;
    }
    setPhoneError(null);
    onStart(check.result);
  };

  return (
    <form className="setup" onSubmit={submit} noValidate>
      <header className="setup__header">
        <h1 className="setup__title">See what each place is worth to you</h1>
        <p className="setup__lead">Three steps. Under a minute.</p>
      </header>

      <fieldset className="setup__step">
        <legend className="setup__legend">
          <span className="setup__num" aria-hidden="true">
            1
          </span>
          Which cards do you have linked?
        </legend>
        <p className="setup__help">Pick by name. We never ask for card numbers.</p>
        <div className="setup__cards">
          {cards.map((card) => {
            const selected = state.cardIds.includes(card.id);
            return (
              <button
                key={card.id}
                type="button"
                aria-pressed={selected}
                className="setup__card"
                onClick={() => setState((s) => ({ ...s, cardIds: toggleCard(s.cardIds, card.id) }))}
              >
                <span className="setup__check" aria-hidden="true">
                  {selected ? "✓" : ""}
                </span>
                {card.name}
              </button>
            );
          })}
        </div>
        {state.cardIds.length === 0 && (
          <p className="setup__help">No cards? You still see Bilt points and perks.</p>
        )}
      </fieldset>

      <fieldset className="setup__step">
        <legend className="setup__legend">
          <span className="setup__num" aria-hidden="true">
            2
          </span>
          What can we use?
        </legend>
        <p className="setup__help">Each one is separate. You can turn any of them off later.</p>
        <div className="setup__toggles">
          <Toggle
            label="Location while the app is open"
            description="Your route never leaves your phone."
            checked={state.optIns.location}
            onChange={setOptIn("location")}
          />
          <Toggle
            label="Personalized offers"
            description="Merchants see groups, never you."
            checked={state.optIns.offers}
            onChange={setOptIn("offers")}
          />
          <Toggle
            label="Text messages"
            description="Up to 3 a day. Reply STOP to end."
            checked={state.optIns.texts}
            onChange={setOptIn("texts")}
          />
        </div>
      </fieldset>

      {state.optIns.texts && (
        <fieldset className="setup__step">
          <legend className="setup__legend">
            <span className="setup__num" aria-hidden="true">
              3
            </span>
            Where do we text you?
          </legend>
          <label htmlFor={phoneId} className="setup__label">
            Phone number
          </label>
          <input
            id={phoneId}
            className="setup__input"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="212 555 0123"
            value={state.phoneInput}
            aria-invalid={phoneError ? true : undefined}
            aria-describedby={phoneError ? `${phoneErrorId} ${phoneHelpId}` : phoneHelpId}
            onChange={(e) => setState((s) => ({ ...s, phoneInput: e.target.value }))}
          />
          {phoneError && (
            <p id={phoneErrorId} className="setup__error" role="alert">
              {phoneError}
            </p>
          )}
          <p id={phoneHelpId} className="setup__help">
            US numbers only. We use it only for these texts.
          </p>
        </fieldset>
      )}

      <div className="setup__footer">
        <Button type="submit" block>
          {state.optIns.location ? "Show rewards near me" : "Show rewards"}
        </Button>
        {!state.optIns.location && (
          <p className="setup__help setup__help--center">Location is off. You can search for a street instead.</p>
        )}
      </div>
    </form>
  );
}
