// Search without location: a fixed list of spots in the walk area, plus the loaded place names.
// No geocoding service: it would need a new dependency or key. The search runs on the phone.

import type { PlaceWithRewards } from "../../lib/contract";
import type { LatLng } from "../lib/geo";

export interface Spot extends LatLng {
  name: string;
  /** Other words that find this spot. Lower case. */
  aliases?: string[];
}

// Guess: coordinates read from OpenStreetMap by hand, accurate to about 30 m.
export const SPOTS: readonly Spot[] = [
  { name: "Chelsea Market", lat: 40.7424, lng: -74.0061, aliases: ["9th ave", "15th st", "chelsea"] },
  { name: "Pier 57", lat: 40.7437, lng: -74.0097, aliases: ["pier", "11th ave", "little island"] },
  { name: "High Line at 14th St", lat: 40.7419, lng: -74.0079, aliases: ["high line", "highline", "14th st", "10th ave"] },
  { name: "Meatpacking District", lat: 40.7397, lng: -74.0078, aliases: ["meatpacking", "gansevoort", "washington st", "13th st"] },
  { name: "Bleecker St", lat: 40.7326, lng: -74.0035, aliases: ["bleecker", "west village", "7th ave"] },
  { name: "Hudson St and Christopher St", lat: 40.7335, lng: -74.0066, aliases: ["hudson", "christopher"] },
  { name: "Perry St", lat: 40.7357, lng: -74.003, aliases: ["perry", "w 4th", "west 4th"] },
  { name: "8th Ave and 14th St", lat: 40.7397, lng: -74.0026, aliases: ["8th ave", "abingdon"] },
  { name: "9th Ave and 20th St", lat: 40.7447, lng: -74.0035, aliases: ["20th st", "chelsea 20th"] },
];

/** The spot names for quick picks. */
export const QUICK_PICKS = ["Chelsea Market", "Pier 57", "Bleecker St"];

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/\bstreet\b/g, "st")
    .replace(/\bavenue\b/g, "ave")
    .replace(/\bwest\b/g, "w")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Finds a spot or a loaded place for the search text. Null when nothing matches.
 * Order: exact spot name, spot name or alias that contains the text (or the reverse), place name.
 */
export function findSpot(query: string, places: readonly PlaceWithRewards[] = []): Spot | null {
  const q = normalize(query);
  if (!q) return null;

  const exact = SPOTS.find((s) => normalize(s.name) === q);
  if (exact) return exact;

  for (const s of SPOTS) {
    const words = [s.name, ...(s.aliases ?? [])].map(normalize);
    if (words.some((w) => w.includes(q) || q.includes(w))) return s;
  }

  const place = places.find((p) => normalize(p.name).includes(q));
  return place ? { name: place.name, lat: place.lat, lng: place.lng } : null;
}
