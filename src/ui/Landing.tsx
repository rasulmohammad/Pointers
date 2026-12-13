// Landing screen: the first screen a new member sees.
// Presentational only. Props in, callbacks out. Styles: src/ui/landing.css.

import { Button, Card } from "./components";
import { StateBox } from "./states";
import "./landing.css";

export interface LandingProps {
  onBilt(): void;
  onDemo(): void;
  /** Opens the code sign-in, which opens a saved copy of real Bilt data. Shown when Bilt is not available. */
  onCode(): void;
  /** False when the app does not run on the local demo laptop (Bilt accepts only that redirect). */
  biltAvailable: boolean;
  busy?: boolean;
  error?: string | null;
  /** Which kind of account the panel is for. Shows the role switch only with onRoleChange. */
  role?: LandingRole;
  onRoleChange?(role: LandingRole): void;
  /** Signs in as the restaurant and opens the merchant console. */
  onMerchant?(): void;
  /** The restaurant the merchant signs in as. */
  merchantName?: string;
  /** One line under the restaurant name, for example its address. */
  merchantDetail?: string;
}

export type LandingRole = "member" | "merchant";

const ROLES: { id: LandingRole; label: string }[] = [
  { id: "member", label: "I'm a member" },
  { id: "merchant", label: "I run a restaurant" },
];

export function Landing({
  onBilt,
  onDemo,
  onCode,
  biltAvailable,
  busy = false,
  error,
  role = "member",
  onRoleChange,
  onMerchant,
  merchantName = "your restaurant",
  merchantDetail = "Chelsea · demo restaurant",
}: LandingProps) {
  const merchant = role === "merchant" && onMerchant !== undefined;
  return (
    <main className="landing">
      <div className="landing__intro">
        <div className="landing__logo">
          <span className="landing__mark" aria-hidden="true" />
          <span className="landing__name">Pointers</span>
        </div>
        {merchant ? (
          <>
            <h1 className="landing__title">Fill your slow hours with Bilt members.</h1>
            <p className="landing__lead">
              See sales and stock as they happen. An agent spots a slow hour or extra stock, and brings members in
              with a reward you approve.
            </p>
          </>
        ) : (
          <>
            <h1 className="landing__title">Every block pays you back. See it as you walk.</h1>
            <p className="landing__lead">
              Pointers ranks the restaurants around you by what a visit is worth: Bilt points, your best card, perks
              and offers. One number per place.
            </p>
          </>
        )}
      </div>
      <Card as="section" className="landing__panel">
        {onRoleChange && (
          <div className="landing__roles" role="radiogroup" aria-label="Sign in as">
            {ROLES.map((r) => (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={role === r.id}
                className="landing__role"
                onClick={() => onRoleChange(r.id)}
                disabled={busy}
              >
                {r.label}
              </button>
            ))}
          </div>
        )}
        <div className="landing__panel-head">
          <h2 className="landing__panel-title">{merchant ? "Sign in to your restaurant" : "Get started"}</h2>
          <p className="landing__caption">
            {merchant ? "Bilt for Business. Best on a laptop or tablet." : "Best on your phone, while you walk."}
          </p>
        </div>
        {error && <StateBox tone="error" role="alert" title={error} />}
        {merchant ? (
          <div className="landing__actions">
            <div className="landing__place">
              <span className="landing__place-mark" aria-hidden="true" />
              <div>
                <strong>{merchantName}</strong>
                <div className="landing__caption">{merchantDetail}</div>
              </div>
            </div>
            <Button block onClick={onMerchant} disabled={busy}>
              {`Continue as ${merchantName}`}
            </Button>
            <p className="landing__caption landing__note">Demo restaurant. Sales, stock and members are simulated.</p>
          </div>
        ) : (
        <div className="landing__actions">
          {biltAvailable ? (
            <Button block onClick={onBilt} disabled={busy}>
              Continue with Bilt
            </Button>
          ) : (
            <>
              <Button block onClick={onCode} disabled={busy}>
                Sign in with your code
              </Button>
              <p className="landing__caption landing__note">
                Bilt sign-in works only on the local app. Your code opens a saved copy of your Bilt data.
              </p>
            </>
          )}
          <Button block variant="secondary" onClick={onDemo} disabled={busy}>
            Try the demo account
          </Button>
        </div>
        )}
        <p className="landing__caption landing__area">
          {merchant
            ? "You see groups and totals only, never who a member is or where they are."
            : "Chelsea and the West Village. Your route stays on your phone."}
        </p>
      </Card>
    </main>
  );
}
