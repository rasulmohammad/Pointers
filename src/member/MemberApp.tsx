import "../styles/tokens.css";
import { useState } from "react";
import { CreateAccountForm, LogInForm } from "../ui/AuthForms";
import { Landing } from "../ui/Landing";
import { LiveRewardsSettings } from "../ui/LiveRewardsSettings";
import { LocationAsk, PhoneOptIn } from "../ui/Permissions";
import { isLiveRewardsOn, logIn, logOut, loadSession, registerAccount, updateLiveRewards, type Account } from "./authStore";
import { DestinationScreen } from "./DestinationScreen";
import { legacyCleanup } from "./legacyCleanup";
import { saveMemberOptIn } from "./memberApi";
import { NearbyScreen } from "./NearbyScreen";
import type { StoredSetup } from "./setupStore";
import { useLiveLocation } from "./useLiveLocation";
import { usePlaces } from "./usePlaces";
import "./member.css";
import "./onboarding.css";

type AuthScreen = "landing" | "create" | "login";

// Live rewards on: GPS list, nudges and texts. The card picker is gone for now, so no linked cards.
const LIVE_SETUP: StoredSetup = { cardIds: [], optIns: { location: true, offers: false, texts: true } };

/** Saves the opt-in on the server. A failure must not block the member, so it only logs. */
function syncOptIn(account: Account) {
  const { phone, location } = account.liveRewards;
  const on = location === "allowed" && phone !== null;
  saveMemberOptIn({ member_id: account.memberId, phone: on ? phone : null, opted_in_texts: on }).catch((err: unknown) =>
    console.warn("Could not save the text opt-in on the server.", err),
  );
}

// Delete the old email accounts once, before any state loads.
legacyCleanup();

const DEMO_ERROR = "The demo account is not available. Run netlify dev.";

/** Entry point for the member app. src/App.tsx renders this. */
export function MemberApp() {
  const places = usePlaces();
  const location = useLiveLocation();
  const [account, setAccount] = useState<Account | null>(() => loadSession());
  const [authScreen, setAuthScreen] = useState<AuthScreen>("landing");
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const goTo = (screen: AuthScreen) => {
    setAuthError(null);
    setAuthScreen(screen);
  };

  const finishAuth = async (attempt: Promise<{ ok: true; account: Account } | { ok: false; error: string }>) => {
    setBusy(true);
    const result = await attempt;
    setBusy(false);
    if (!result.ok) {
      setAuthError(result.error);
      return;
    }
    setAuthError(null);
    setAccount(result.account);
  };

  const update = (patch: Partial<Account["liveRewards"]>, sync = false) => {
    if (!account) return;
    const next = updateLiveRewards(account.email, patch);
    setAccount(next);
    if (sync) syncOptIn(next);
  };

  // Called straight from the tap, so Safari shows the location prompt.
  const allowLocation = () => {
    location.start();
    update({ location: "allowed" }, account?.liveRewards.phone != null);
  };

  if (!account) {
    // Landing has its own full-width <main>, so it can use two columns on desktop.
    if (authScreen === "landing") {
      const startDemo = async () => {
        setBusy(true);
        setAuthError(null);
        try {
          const res = await fetch("/api/demo-login", { method: "POST", credentials: "same-origin" });
          if (!res.ok) throw new Error(`demo-login returned ${res.status}`);
          window.location.assign("/account");
        } catch {
          setAuthError(DEMO_ERROR);
          setBusy(false);
        }
      };
      return (
        <Landing
          onBilt={() => window.location.assign("/api/bilt/login")}
          onDemo={() => void startDemo()}
          biltAvailable={window.location.port === "45454"}
          busy={busy}
          error={authError}
        />
      );
    }
    return (
      <main className="member">
        {authScreen === "create" ? (
          <CreateAccountForm
            onSubmit={(v) => finishAuth(registerAccount(v))}
            onLogIn={() => goTo("login")}
            onBack={() => goTo("landing")}
            error={authError}
            busy={busy}
          />
        ) : (
          <LogInForm
            onSubmit={(v) => finishAuth(logIn(v.email, v.password))}
            onCreateAccount={() => goTo("create")}
            onBack={() => goTo("landing")}
            error={authError}
            busy={busy}
          />
        )}
      </main>
    );
  }

  const live = account.liveRewards;

  if (live.location === "unasked") {
    return (
      <main className="member">
        <LocationAsk onAllow={allowLocation} onNotNow={() => update({ location: "declined" })} />
      </main>
    );
  }

  if (live.location === "allowed" && !live.phoneAsked) {
    return (
      <main className="member">
        <PhoneOptIn
          onSubmit={(phone) => update({ phone, phoneAsked: true }, true)}
          onDecline={() => update({ phone: null, phoneAsked: true }, true)}
        />
      </main>
    );
  }

  if (settingsOpen) {
    return (
      <main className="member">
        <LiveRewardsSettings
          name={account.name}
          state={live}
          locationBlocked={location.error?.kind === "denied"}
          onAllowLocation={allowLocation}
          onAddPhone={(phone) => update({ phone, phoneAsked: true }, true)}
          onTurnOffTexts={() => update({ phone: null }, true)}
          onBack={() => setSettingsOpen(false)}
          onLogOut={() => {
            location.stop();
            logOut();
            setSettingsOpen(false);
            setAccount(null);
            goTo("landing");
          }}
        />
      </main>
    );
  }

  const openSettings = () => setSettingsOpen(true);

  return (
    <>
      {isLiveRewardsOn(live) ? (
        <NearbyScreen places={places} setup={LIVE_SETUP} location={location} onChangeCards={openSettings} />
      ) : (
        <DestinationScreen places={places} onOpenSettings={openSettings} />
      )}
      <button type="button" className="onboarding__settings" onClick={openSettings}>
        Settings
      </button>
    </>
  );
}
