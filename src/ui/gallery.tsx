// UI gallery: every shared component with fake data.
// Dev only. Open /src/ui/gallery.html while `npm run dev` runs.

import { StrictMode, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "../styles/tokens.css";
import {
  Badge,
  Button,
  Card,
  EstimatedBadge,
  NudgePopup,
  PlaceCard,
  PlaceListSkeleton,
  SimulatedBadge,
  Skeleton,
  Toggle,
} from "./components";
import { fakeCards } from "../../lib/fakes";
import { nearbyPlaces, nudge, placeOfferUsedUp, placeWithOffer } from "./fixtures";
import type { PlaceCardData } from "./components";
import { LocationMark } from "./LocationMark";
import { ReorderList } from "./ReorderList";
import { Setup } from "./Setup";
import { LoadError, LocationFallback, NothingNearby, WhichPlace } from "./states";
import "./gallery.css";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="gallery__section">
      <h2 className="gallery__h2">{title}</h2>
      {children}
    </section>
  );
}

function Gallery() {
  const [log, setLog] = useState<string>("No action yet.");
  const [walkMode, setWalkMode] = useState(true);
  const [texts, setTexts] = useState(false);
  const [nudgeOpen, setNudgeOpen] = useState(false);
  const act = (what: string) => () => setLog(what);
  const [walkList, setWalkList] = useState<PlaceCardData[]>(nearbyPlaces.filter((p) => p.openNow !== false));

  // Fake a few steps of walking: distances change and the ranking changes with them.
  const walk = () =>
    setWalkList((list) => {
      const moved = list.map((p, i) => ({
        ...p,
        distanceM: Math.max(40, p.distanceM + (i === list.length - 1 ? -260 : 90)),
        valueCents: i === list.length - 1 ? p.valueCents + 900 : p.valueCents,
      }));
      return [...moved].sort((a, b) => b.valueCents - a.valueCents);
    });

  return (
    <main className="gallery">
      <h1 className="gallery__h1">UI gallery</h1>
      <p className="gallery__log" aria-live="polite">
        Last action: {log}
      </p>

      <Section title="Button">
        <div className="gallery__row">
          <Button onClick={act("Primary")}>Primary</Button>
          <Button variant="secondary" onClick={act("Secondary")}>
            Secondary
          </Button>
          <Button variant="ghost" onClick={act("Ghost")}>
            Ghost
          </Button>
          <Button disabled>Disabled</Button>
        </div>
        <Button block onClick={act("Show rewards near me")}>
          Show rewards near me
        </Button>
      </Section>

      <Section title="Badge">
        <div className="gallery__row">
          <EstimatedBadge />
          <SimulatedBadge />
          <Badge tone="success">Rule saved</Badge>
          <Badge tone="error">Offer used up</Badge>
          <Badge>Neutral</Badge>
        </div>
      </Section>

      <Section title="Card">
        <Card>
          <strong>Card title</strong>
          <span>Body text inside a card.</span>
        </Card>
        <Card muted>
          <strong>Muted card</strong>
          <span>For closed places.</span>
        </Card>
      </Section>

      <Section title="Toggle">
        <Card>
          <Toggle label="Walk mode" description="Nudges only while you walk." checked={walkMode} onChange={setWalkMode} />
          <Toggle label="Text messages" description="Get nudges as a text. Reply STOP to end." checked={texts} onChange={setTexts} />
          <Toggle label="Disabled" checked={false} onChange={() => undefined} disabled />
        </Card>
      </Section>

      <Section title="Skeleton">
        <Skeleton width="60%" />
        <PlaceListSkeleton rows={2} />
      </Section>

      <Section title="PlaceCard: full">
        <PlaceCard place={placeWithOffer} onTakeMeThere={(id) => setLog(`Take me there ${id}`)} onNotToday={(id) => setLog(`Not today ${id}`)} />
        <PlaceCard place={placeOfferUsedUp} onTakeMeThere={(id) => setLog(`Take me there ${id}`)} onNotToday={(id) => setLog(`Not today ${id}`)} />
      </Section>

      <Section title="PlaceCard: compact list">
        <ul className="ui-place-list">
          {nearbyPlaces.map((p) => (
            <li key={p.id}>
              <PlaceCard place={p} compact onSelect={(id) => setLog(`Select ${id}`)} />
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Location mark (you are here)">
        <div className="gallery__map">
          <LocationMark />
          <LocationMark variant="dot" />
        </div>
        <p className="gallery__log">Brand mark, then the neutral fallback. Shown on a map-like background.</p>
      </Section>

      <Section title="Re-ordering while walking">
        <Button variant="secondary" onClick={walk}>
          Walk 50 m
        </Button>
        <ReorderList
          className="ui-place-list"
          label="Places near you, best value first"
          items={walkList}
          getKey={(p) => p.id}
          renderItem={(p) => <PlaceCard place={p} compact onSelect={(id) => setLog(`Select ${id}`)} />}
        />
      </Section>

      <Section title="State: nothing nearby">
        <NothingNearby onShowClosed={act("Show closed places")} />
      </Section>

      <Section title="State: location denied">
        <LocationFallback
          reason="denied"
          suggestions={["Chelsea Market", "Bleecker St", "Pier 57"]}
          onSearch={(q) => setLog(`Search ${q}`)}
        />
      </Section>

      <Section title="State: location unavailable">
        <LocationFallback reason="unavailable" onSearch={(q) => setLog(`Search ${q}`)} onRetry={act("Retry location")} />
      </Section>

      <Section title="State: low GPS confidence">
        <WhichPlace
          options={nearbyPlaces.slice(0, 2).map((p) => ({ id: p.id, name: p.name, distanceM: p.distanceM }))}
          onPick={(id) => setLog(`At ${id}`)}
          onNeither={act("None of these")}
        />
      </Section>

      <Section title="State: load error">
        <LoadError onRetry={act("Try again")} />
      </Section>

      <Section title="Setup screen">
        <Card>
          <Setup
            cards={fakeCards.map(({ id, name }) => ({ id, name }))}
            onStart={(result) => setLog(`Start ${JSON.stringify(result)}`)}
          />
        </Card>
      </Section>

      <Section title="NudgePopup">
        <Button variant="secondary" onClick={() => setNudgeOpen(true)}>
          Open the nudge
        </Button>
        <NudgePopup
          open={nudgeOpen}
          {...nudge}
          onShowMe={() => {
            setNudgeOpen(false);
            setLog("Show me");
          }}
          onNotNow={() => {
            setNudgeOpen(false);
            setLog("Not now");
          }}
          onDontAskHere={() => {
            setNudgeOpen(false);
            setLog("Don't ask here");
          }}
        />
      </Section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Gallery />
  </StrictMode>,
);
