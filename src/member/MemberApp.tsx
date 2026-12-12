import "../styles/tokens.css";
import { useState } from "react";
import { Button, PlaceListSkeleton } from "../ui/components";
import { Setup } from "../ui/Setup";
import type { SetupResult } from "../ui/setup-logic";
import { NearbyScreen } from "./NearbyScreen";
import { clearSetup, loadSetup, saveSetup, type StoredSetup } from "./setupStore";
import { useLiveLocation } from "./useLiveLocation";
import { usePlaces } from "./usePlaces";
import "./member.css";

/** Entry point for the member app. src/App.tsx renders this. */
export function MemberApp() {
  const places = usePlaces();
  const location = useLiveLocation();
  const [setup, setSetup] = useState<StoredSetup | null>(() => loadSetup());

  const onStart = (result: SetupResult) => {
    setSetup(saveSetup(result));
    // The setup form submit is a tap, so Safari shows the location prompt.
    if (result.optIns.location) location.start();
  };

  if (!setup) {
    return (
      <main className="member">
        <section className="member__body">
          {places.status === "ready" ? (
            <Setup cards={places.data.cards.map((c) => ({ id: c.id, name: c.name }))} onStart={onStart} />
          ) : places.status === "error" ? (
            <>
              <p role="alert" className="member__error">
                {places.message}
              </p>
              <Button variant="secondary" block onClick={places.retry}>
                Try again
              </Button>
            </>
          ) : (
            <PlaceListSkeleton rows={3} />
          )}
        </section>
      </main>
    );
  }

  return (
    <NearbyScreen
      places={places}
      setup={setup}
      location={location}
      onChangeCards={() => {
        location.stop();
        clearSetup();
        setSetup(null);
      }}
    />
  );
}
