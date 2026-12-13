// Fake data for the UI gallery only. Built from lib/fakes so the names match the rest of the app.
// The member app computes PlaceCardData itself. These values are hand-picked to show each state.

import { fakeCards, fakePartners, fakePlaces } from "../../lib/fakes";
import type { PlaceCardData } from "./components";
import { estimateBiltPoints } from "./points";

function base(placeId: string): Pick<PlaceCardData, "id" | "name" | "cuisine" | "biltPointsRate" | "perk" | "confirmed"> {
  const place = fakePlaces.find((p) => p.id === placeId);
  if (!place) throw new Error(`No fake place ${placeId}`);
  const partner = fakePartners.find((p) => p.place_id === placeId) ?? null;
  return {
    id: place.id,
    name: place.name,
    cuisine: place.cuisine,
    biltPointsRate: partner?.bilt_points_rate ?? null,
    perk: partner?.perk ?? null,
    confirmed: partner?.confirmed ?? true,
  };
}

const diningCard = fakeCards[0];

/** A partner with an offer: the top of the list. */
export const placeWithOffer: PlaceCardData = {
  ...base("p1"),
  openNow: true,
  distanceM: 160,
  valueCents: 1420,
  bestCard: { name: diningCard.name, rate: diningCard.earn_rates.dining ?? 1 },
  offer: { text: "Free dessert until 5pm", valueCents: 600, usedUp: false },
  simulated: true,
};

/** A partner with no offer. */
export const placePartner: PlaceCardData = {
  ...base("p5"),
  openNow: true,
  distanceM: 420,
  valueCents: 610,
  bestCard: { name: diningCard.name, rate: diningCard.earn_rates.dining ?? 1 },
  offer: null,
  simulated: true,
};

/** An offer that is used up. The card says so instead of hiding it. */
export const placeOfferUsedUp: PlaceCardData = {
  ...base("p8"),
  openNow: true,
  distanceM: 650,
  valueCents: 330,
  bestCard: { name: diningCard.name, rate: diningCard.earn_rates.dining ?? 1 },
  offer: { text: "Free coffee with breakfast", valueCents: 350, usedUp: true },
  simulated: true,
};

/** A closed place, shown greyed out. */
export const placeClosed: PlaceCardData = {
  ...base("p9"),
  openNow: false,
  distanceM: 900,
  valueCents: 520,
  bestCard: { name: diningCard.name, rate: diningCard.earn_rates.dining ?? 1 },
  offer: null,
  simulated: true,
};

export const nearbyPlaces: PlaceCardData[] = [placeWithOffer, placePartner, placeOfferUsedUp, placeClosed];

export const nudge = {
  placeName: placeWithOffer.name,
  whereText: "2 min ahead",
  points: estimateBiltPoints(placeWithOffer.cuisine, placeWithOffer.biltPointsRate),
  message: "3x Bilt points plus your dining card, and a free dessert just for you until 5pm.",
};
