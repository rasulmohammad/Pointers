// Code sign-in for the deployed site, where Bilt sign-in cannot work.
// Step 1: phone number (any number, not checked or kept). Step 2: the secret code.
// The right code opens a saved copy of real Bilt data. Styles: src/ui/permissions.css.

import { useId, useState, type FormEvent } from "react";
import { Button } from "./components";
import "./permissions.css";

export interface CodeSignInProps {
  onSubmit(phone: string, code: string): Promise<void>;
  onBack(): void;
  busy?: boolean;
  error?: string | null;
  /** Tests only. */
  initialStep?: "phone" | "code";
}

export function CodeSignIn({ onSubmit, onBack, busy = false, error = null, initialStep = "phone" }: CodeSignInProps) {
  const [step, setStep] = useState(initialStep);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const inputId = useId();
  const errorId = useId();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (step === "phone") {
      if (phone.trim()) setStep("code");
      return;
    }
    if (code) void onSubmit(phone.trim(), code);
  };

  return (
    <div className="permissions">
      <form className="permissions__form" onSubmit={submit} noValidate>
        <div className="permissions__top">
          <span className="permissions__badge">Demo sign-in</span>
          <h1 className="permissions__title">{step === "phone" ? "Type in your phone number." : "Type in your code."}</h1>
          <p className="permissions__muted">
            This is not Bilt sign-in. Bilt sign-in works only on the local app, so this site keeps a saved copy of
            the Bilt data. Your code opens it.
          </p>
          <div className="permissions__field">
            <label htmlFor={inputId} className="permissions__label">
              {step === "phone" ? "Phone number" : "Code"}
            </label>
            {step === "phone" ? (
              <input
                key="phone"
                id={inputId}
                className="permissions__input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="212 555 0123"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            ) : (
              <input
                key="code"
                id={inputId}
                className="permissions__input"
                type="password"
                autoComplete="one-time-code"
                autoFocus
                value={code}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onChange={(e) => setCode(e.target.value)}
              />
            )}
            {error && (
              <p id={errorId} className="permissions__error" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
        <div className="permissions__bottom permissions__bottom--stack">
          <Button type="submit" block disabled={busy}>
            {step === "phone" ? "Continue" : "Sign in"}
          </Button>
          <button type="button" className="permissions__quiet" onClick={onBack} disabled={busy}>
            Back
          </button>
        </div>
      </form>
    </div>
  );
}
