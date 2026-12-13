// Landing screen: the first screen a new member sees.
// Presentational only. Props in, callbacks out. Styles: src/ui/landing.css.

import { Button, Card } from "./components";
import { StateBox } from "./states";
import "./landing.css";

export interface LandingProps {
  onBilt(): void;
  onDemo(): void;
  /** False when the app does not run on the local demo laptop (Bilt accepts only that redirect). */
  biltAvailable: boolean;
  busy?: boolean;
  error?: string | null;
}

export function Landing({ onBilt, onDemo, biltAvailable, busy = false, error }: LandingProps) {
  return (
    <main className="landing">
      <div className="landing__intro">
        <div className="landing__logo">
          <span className="landing__mark" aria-hidden="true" />
          <span className="landing__name">Pointers</span>
        </div>
        <h1 className="landing__title">Every block pays you back. See it as you walk.</h1>
        <p className="landing__lead">
          Pointers ranks the restaurants around you by what a visit is worth: Bilt points, your best card, perks and
          offers. One number per place.
        </p>
      </div>
      <Card as="section" className="landing__panel">
        <div className="landing__panel-head">
          <h2 className="landing__panel-title">Get started</h2>
          <p className="landing__caption">Best on your phone, while you walk.</p>
        </div>
        {error && <StateBox tone="error" role="alert" title={error} />}
        <div className="landing__actions">
          <Button block onClick={onBilt} disabled={busy || !biltAvailable}>
            Continue with Bilt
          </Button>
          {!biltAvailable && (
            <p className="landing__caption landing__note">Bilt sign-in works only on the local demo laptop.</p>
          )}
          <Button block variant="secondary" onClick={onDemo} disabled={busy}>
            Try the demo account
          </Button>
        </div>
        <p className="landing__caption landing__area">Chelsea and the West Village. Your route stays on your phone.</p>
      </Card>
    </main>
  );
}
