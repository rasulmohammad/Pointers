import "../styles/tokens.css";
import { useCallback, useEffect, useState } from "react";
import type { AccountView, AgentContext } from "../../lib/bilt/types";
import { AccountScreen } from "../account/AccountScreen";
import { codeLogIn, demoLogIn, getContext, getMe, logOutBilt, refreshMe } from "../account/accountApi";
import { CodeSignIn } from "../ui/CodeSignIn";
import { StateBox } from "../ui/states";
import { openMerchantConsole } from "../merchant/MerchantApp";
import { merchantData } from "../merchant/session";
import { Landing, type LandingRole } from "../ui/Landing";
import { LiveRewardsSettings } from "../ui/LiveRewardsSettings";
import { LocationAsk, PhoneOptIn } from "../ui/Permissions";
import { isLiveRewardsOn, loadLiveRewards, saveLiveRewards, setCurrentMemberId, type Account } from "./authStore";
import { DestinationScreen } from "./DestinationScreen";
import { legacyCleanup } from "./legacyCleanup";
import { resyncOptIn, saveMemberOptIn } from "./memberApi";
import { NearbyScreen } from "./NearbyScreen";
import type { StoredSetup } from "./setupStore";
import { useLiveLocation } from "./useLiveLocation";
import { usePlaces } from "./usePlaces";
import "./member.css";
import "./onboarding.css";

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
const BILT_ERRORS: Record<string, string> = {
  access_denied: "Bilt sign-in was cancelled.",
  state: "The sign-in link expired. Try again.",
  token: "Bilt did not accept the sign-in. Try again.",
  save: "We could not save your account. Try again.",
};

/** Reads ?bilt_error from the callback, then removes it from the address bar. */
function takeBiltError(): string | null {
  const url = new URL(window.location.href);
  const code = url.searchParams.get("bilt_error");
  if (!code) return null;
  url.searchParams.delete("bilt_error");
  window.history.replaceState(null, "", url.pathname + url.search);
  return BILT_ERRORS[code] ?? "Bilt sign-in failed. Try again.";
}

const onAccountPath = () => window.location.pathname.replace(/\/$/, "") === "/account";

/** Entry point for the member app. src/App.tsx renders this. */
export function MemberApp() {
  const places = usePlaces();
  const location = useLiveLocation();
  // undefined = still loading the session.
  const [view, setView] = useState<AccountView | null | undefined>(undefined);
  const [context, setContext] = useState<AgentContext | null>(null);
  const [live, setLive] = useState(() => loadLiveRewards(""));
  const [authError, setAuthError] = useState<string | null>(() => takeBiltError());
  const [busy, setBusy] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(onAccountPath);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [role, setRole] = useState<LandingRole>("member");

  const signedIn = useCallback((v: AccountView | null) => {
    setView(v);
    setCurrentMemberId(v?.member_id ?? null);
    if (!v) return;
    const loaded = loadLiveRewards(v.member_id);
    setLive(loaded);
    void resyncOptIn(v.member_id, loaded);
  }, []);

  useEffect(() => {
    getMe()
      .then(signedIn)
      .catch((err: unknown) => {
        console.warn("Could not load the session.", err);
        signedIn(null);
      });
  }, [signedIn]);

  useEffect(() => {
    const onPop = () => setAccountOpen(onAccountPath());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Load the agent JSON when the account page opens, and again after each refresh.
  useEffect(() => {
    if (!accountOpen || !view) return;
    getContext()
      .then(setContext)
      .catch(() => setContext(null));
  }, [accountOpen, view]);

  const account: Account | null = view ? { memberId: view.member_id, name: view.name ?? "Bilt member", liveRewards: live } : null;

  const update = (patch: Partial<Account["liveRewards"]>, sync = false) => {
    if (!account) return;
    const next = { ...live, ...patch };
    saveLiveRewards(account.memberId, next);
    setLive(next);
    if (sync) syncOptIn({ ...account, liveRewards: next });
  };

  // Called straight from the tap, so Safari shows the location prompt.
  const allowLocation = () => {
    location.start();
    update({ location: "allowed" }, live.phone != null);
  };

  // After sign-in, start at the location step, also when the address is still /account from an earlier visit.
  const leaveAccountPath = () => {
    window.history.replaceState(null, "", "/");
    setAccountOpen(false);
  };
  const openAccount = (open: boolean) => {
    window.history.pushState(null, "", open ? "/account" : "/");
    setAccountOpen(open);
  };

  const logOut = async () => {
    location.stop();
    await logOutBilt().catch(() => undefined);
    setSettingsOpen(false);
    signedIn(null);
    window.history.replaceState(null, "", "/");
    setAccountOpen(false);
  };

  const refresh = async () => {
    setRefreshing(true);
    setRefreshError(null);
    try {
      signedIn(await refreshMe());
    } catch (err) {
      setRefreshError(err instanceof Error ? err.message : "Could not refresh.");
    } finally {
      setRefreshing(false);
    }
  };

  if (view === undefined) {
    return (
      <main className="member">
        <StateBox title="Loading your account" />
      </main>
    );
  }

  if (!account || !view) {
    const startDemo = async () => {
      setBusy(true);
      setAuthError(null);
      try {
        await demoLogIn();
        signedIn(await getMe());
        leaveAccountPath();
      } catch {
        setAuthError(DEMO_ERROR);
      } finally {
        setBusy(false);
      }
    };
    if (codeOpen) {
      const startCode = async (phone: string, code: string) => {
        setBusy(true);
        setAuthError(null);
        try {
          await codeLogIn(phone, code);
          signedIn(await getMe());
          leaveAccountPath();
          setCodeOpen(false);
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : "Could not sign in.");
        } finally {
          setBusy(false);
        }
      };
      return (
        <main className="member">
          <CodeSignIn
            onSubmit={startCode}
            onBack={() => {
              setCodeOpen(false);
              setAuthError(null);
            }}
            busy={busy}
            error={authError}
          />
        </main>
      );
    }
    // Landing has its own full-width <main>, so it can use two columns on desktop.
    return (
      <Landing
        onBilt={() => window.location.assign("/api/bilt/login")}
        onDemo={() => void startDemo()}
        onCode={() => {
          setAuthError(null);
          setCodeOpen(true);
        }}
        biltAvailable={window.location.port === "45454"}
        busy={busy}
        error={authError}
        role={role}
        onRoleChange={setRole}
        onMerchant={openMerchantConsole}
        merchantName={merchantData().merchant.name}
        merchantDetail={merchantData().detail}
      />
    );
  }

  if (accountOpen) {
    return (
      <main className="member">
        <AccountScreen
          view={view}
          context={context}
          onRefresh={() => void refresh()}
          refreshing={refreshing}
          refreshError={refreshError}
          onBack={() => openAccount(false)}
          onLogOut={() => void logOut()}
        />
      </main>
    );
  }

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
          onLogOut={() => void logOut()}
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
      {/* Account and Settings: icon buttons, one column in the top-right corner. The names stay for screen readers. */}
      <div className="onboarding__corner">
        <button
          type="button"
          className="onboarding__settings"
          aria-label="Account"
          title="Account"
          onClick={() => openAccount(true)}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="10.25" fill="none" stroke="currentColor" strokeWidth="1.75" />
            <circle cx="12" cy="9.5" r="3.5" fill="currentColor" />
            <path d="M5.6 18.6c1.4-2.4 3.8-3.8 6.4-3.8s5 1.4 6.4 3.8" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          </svg>
        </button>
        <button type="button" className="onboarding__settings" aria-label="Settings" title="Settings" onClick={openSettings}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
            <path
              d="M9.81 4.93 L9.97 2.00 L14.03 2.00 L14.19 4.93 L15.45 5.45 L17.64 3.50 L20.50 6.36 L18.55 8.55 L19.07 9.81 L22.00 9.97 L22.00 14.03 L19.07 14.19 L18.55 15.45 L20.50 17.64 L17.64 20.50 L15.45 18.55 L14.19 19.07 L14.03 22.00 L9.97 22.00 L9.81 19.07 L8.55 18.55 L6.36 20.50 L3.50 17.64 L5.45 15.45 L4.93 14.19 L2.00 14.03 L2.00 9.97 L4.93 9.81 L5.45 8.55 L3.50 6.36 L6.36 3.50 L8.55 5.45Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.75" />
          </svg>
        </button>
      </div>
    </>
  );
}
