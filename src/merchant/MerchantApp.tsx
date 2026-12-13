// Entry for /merchant. Signed out: the same first screen as members, set to "I run a restaurant".
// Signed in: the console, which opens on the Live tab.

import { useEffect, useState } from "react";
import { navigate } from "../nav";
import { Landing } from "../ui/Landing";
import { fakeSaveRule } from "./api";
import { MerchantConsole } from "./MerchantConsole";
import { busyPlaceId, fetchLiveBusy, loadMerchantSession, merchantData, saveMerchantSession, signInDemoMerchant, type MerchantSession } from "./session";
import "../styles/tokens.css";
import "./merchant.css";

/** True for one page view after the merchant signs in, so the console can greet them. */
const JUST_SIGNED_IN = "pointers.merchant.welcome";

export function MerchantApp() {
  const [session, setSession] = useState<MerchantSession | null>(loadMerchantSession);
  const [welcome] = useState(() => {
    const on = sessionStorage.getItem(JUST_SIGNED_IN) === "1";
    sessionStorage.removeItem(JUST_SIGNED_IN);
    return on;
  });
  const [greet, setGreet] = useState(welcome);
  const [data, setData] = useState(() => merchantData());

  // Read the restaurant's busy times live through String. The saved snapshot shows until the reply comes.
  useEffect(() => {
    const placeId = busyPlaceId();
    if (!placeId) return;
    let cancelled = false;
    void fetchLiveBusy(placeId).then((live) => {
      if (!cancelled && live) setData(merchantData(undefined, live));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!session) {
    return (
      <Landing
        role="merchant"
        onRoleChange={(r) => r === "member" && navigate("/")}
        onMerchant={() => {
          setSession(signInDemoMerchant());
          setGreet(true);
        }}
        merchantName={data.merchant.name}
        merchantDetail={data.detail}
        onBilt={() => navigate("/")}
        onDemo={() => navigate("/")}
        onCode={() => navigate("/")}
        biltAvailable
      />
    );
  }
  // The demo restaurant is a fake place, not in the database, so rules stay in this page's memory.
  // Switch to postRule when the console uses a real place ID.
  return (
    <MerchantConsole
      data={data}
      saveRule={fakeSaveRule}
      welcome={greet}
      onSignOut={() => {
        saveMerchantSession(null);
        setGreet(false);
        setSession(null);
      }}
    />
  );
}

/** Signs in from the member app's first screen, then opens the console with a greeting. */
export function openMerchantConsole(): void {
  signInDemoMerchant();
  sessionStorage.setItem(JUST_SIGNED_IN, "1");
  navigate("/merchant");
}
