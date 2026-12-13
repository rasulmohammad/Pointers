// Bilt parts of the Nearby screen: the member card, and the "Book a table" card for one partner.

import { useState } from "react";
import type { AvailabilityAnswer, BookAnswer, Slot } from "../../../lib/bilt/live-types";
import { MAX_PARTY_SIZE } from "../../../lib/bilt/live-types";
import { Button } from "../../ui/components";
import { formatPoints } from "../../ui/points";
import { bookBiltTable, fetchAvailability } from "./client";
import type { BiltVenue } from "./match";
import type { BiltStatus } from "./status";

interface StatusCardProps {
  status: BiltStatus | null;
  /** True when the list uses Bilt's live partner rates. */
  liveRates: boolean;
  /** True when the last Bilt search failed. */
  failed: boolean;
}

/** Tier, points and the state of Bilt's live rates. */
export function BiltStatusCard({ status, liveRates, failed }: StatusCardProps) {
  return (
    <section className="bilt-card" aria-label="Your Bilt account">
      {status && (
        <p className="bilt-card__title">
          {status.tier ?? "Bilt member"}
          {status.points !== null && <> · {formatPoints(status.points)} points</>}
        </p>
      )}
      {status?.nextTier && status.pointsToNextTier !== null && (
        <p className="bilt-card__line">
          {formatPoints(status.pointsToNextTier)} tier points to {status.nextTier}
        </p>
      )}
      <p className="bilt-card__line">
        {failed
          ? "Bilt rates are not available right now. The list shows our estimates."
          : liveRates
            ? "Points rates come live from Bilt."
            : "Getting live rates from Bilt…"}
      </p>
      <p className="bilt-card__note">Bilt search uses your location to find places near you.</p>
      {status?.simulated && <p className="bilt-card__note">Demo account: simulated data.</p>}
    </section>
  );
}

type Step =
  | { kind: "start" }
  | { kind: "loading" }
  | { kind: "slots"; answer: AvailabilityAnswer }
  | { kind: "confirm"; answer: AvailabilityAnswer; slot: Slot }
  | { kind: "booking"; slot: Slot }
  | { kind: "done"; slot: Slot; result: BookAnswer }
  | { kind: "error"; message: string };

interface BookCardProps {
  placeName: string;
  venue: BiltVenue;
}

/**
 * Open tables for one Bilt partner, and a booking after a clear confirm step.
 * Bilt's make_reservation has no confirm step of its own, so this card is the only guard.
 */
export function BiltBookCard({ placeName, venue }: BookCardProps) {
  const [party, setParty] = useState(2);
  const [step, setStep] = useState<Step>({ kind: "start" });

  const load = async (size = party) => {
    setStep({ kind: "loading" });
    try {
      setStep({ kind: "slots", answer: await fetchAvailability(venue.catalogId, size) });
    } catch (err) {
      setStep({ kind: "error", message: err instanceof Error ? err.message : "Could not load tables." });
    }
  };

  const changeParty = (size: number) => {
    setParty(size);
    if (step.kind === "slots") void load(size);
  };

  const book = async (slot: Slot) => {
    setStep({ kind: "booking", slot });
    try {
      const result = await bookBiltTable({
        catalogId: venue.catalogId,
        platform: slot.platform,
        partySize: party,
        date: slot.date,
        time: slot.rawTime,
        typeId: slot.typeId,
        confirm: true,
      });
      setStep({ kind: "done", slot, result });
    } catch (err) {
      setStep({ kind: "error", message: err instanceof Error ? err.message : "The booking did not go through." });
    }
  };

  return (
    <section className="bilt-card bilt-book" aria-label={`Book a table at ${placeName}`}>
      <p className="bilt-card__title">
        {placeName}
        {venue.pointsRate !== null && <> · {venue.pointsRate}x Bilt points</>}
      </p>

      {(step.kind === "start" || step.kind === "slots") && (
        <div className="bilt-book__party" role="group" aria-label="Party size">
          <Button variant="secondary" aria-label="Fewer people" disabled={party <= 1} onClick={() => changeParty(party - 1)}>
            −
          </Button>
          <span aria-live="polite">
            {party} {party === 1 ? "person" : "people"}
          </span>
          <Button variant="secondary" aria-label="More people" disabled={party >= MAX_PARTY_SIZE} onClick={() => changeParty(party + 1)}>
            +
          </Button>
        </div>
      )}

      {step.kind === "start" && (
        <Button block onClick={() => void load()}>
          See open tables
        </Button>
      )}

      {step.kind === "loading" && <p className="bilt-card__line">Looking for open tables…</p>}

      {step.kind === "slots" && <SlotList answer={step.answer} onPick={(slot) => setStep({ kind: "confirm", answer: step.answer, slot })} />}

      {step.kind === "confirm" && (
        <div className="bilt-book__confirm" role="alertdialog" aria-label="Confirm the booking">
          <p className="bilt-card__title">
            Book a table for {party} at {placeName}, {step.slot.time} on {step.slot.date}?
          </p>
          <p className="bilt-card__line">
            {step.answer.simulated
              ? "Demo account: no real table is booked."
              : "This books a real table on your Bilt account. Cancel it in the Bilt app if your plans change."}
          </p>
          <div className="bilt-book__actions">
            <Button onClick={() => void book(step.slot)}>Confirm booking</Button>
            <Button variant="ghost" onClick={() => setStep({ kind: "slots", answer: step.answer })}>
              Back
            </Button>
          </div>
        </div>
      )}

      {step.kind === "booking" && <p className="bilt-card__line">Booking {step.slot.time}…</p>}

      {step.kind === "done" &&
        (step.result.success ? (
          <p className="bilt-book__ok" role="status">
            {step.result.simulated
              ? `Demo booking for ${step.slot.time}. No real table was booked.`
              : `Booked for ${step.slot.time}. You see it in the Bilt app.`}
          </p>
        ) : (
          <p className="member__error" role="alert">
            Bilt could not book {step.slot.time}
            {step.result.errorCode ? ` (${step.result.errorCode})` : ""}. Pick another time.
          </p>
        ))}

      {step.kind === "error" && (
        <>
          <p className="member__error" role="alert">
            {step.message}
          </p>
          <Button variant="secondary" onClick={() => void load()}>
            Try again
          </Button>
        </>
      )}
    </section>
  );
}

function SlotList({ answer, onPick }: { answer: AvailabilityAnswer; onPick: (slot: Slot) => void }) {
  if (!answer.hasAvailability) {
    return <p className="bilt-card__line">No open tables in the next few hours.</p>;
  }
  const bookable = answer.slots.filter((s) => s.bookable);
  const elsewhere = answer.bookingUrl ?? answer.slots.find((s) => s.bookingUrl)?.bookingUrl ?? null;
  return (
    <>
      {bookable.length > 0 ? (
        <div className="bilt-book__slots" role="group" aria-label="Open tables">
          {bookable.map((s) => (
            <Button key={`${s.date}-${s.rawTime}-${s.typeId ?? ""}`} variant="secondary" onClick={() => onPick(s)}>
              {s.time}
            </Button>
          ))}
        </div>
      ) : (
        <p className="bilt-card__line">
          This place books on {answer.platform ?? "its own site"}, not in the app.
        </p>
      )}
      {bookable.length === 0 && elsewhere && (
        <a className="bilt-book__link" href={elsewhere} target="_blank" rel="noreferrer">
          Book on {answer.platform ?? "the restaurant site"}
        </a>
      )}
    </>
  );
}
