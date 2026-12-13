import type { OfferType } from "../contract";
import { formatClock } from "../brain/time";
import { offerPhrase, TEXT_FOOTER } from "../brain/wording";

/** "400 bonus points", "a free dessert" or "20% off". The same words as the nudge texts. */
export function offerLabel(offerType: OfferType, offerValue: string): string {
  return offerPhrase({ offer_type: offerType, offer_value: offerValue });
}

export interface BlastTextInput {
  placeName: string;
  offerLabel: string;
  /** New York clock time, "15:00". */
  open: string;
  close: string;
}

/**
 * "Bilt bonus at RH Guesthouse: 400 bonus points if you come in today from 3 PM to 6 PM. Courtesy of Bilt."
 * Then the same STOP footer as the nudge texts.
 */
export function blastText(i: BlastTextInput): string {
  return (
    `Bilt bonus at ${i.placeName}: ${i.offerLabel} if you come in today ` +
    `from ${formatClock(i.open)} to ${formatClock(i.close)}. Courtesy of Bilt.` +
    TEXT_FOOTER
  );
}
