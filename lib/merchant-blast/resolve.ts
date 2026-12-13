import type { Partner, Place } from "../contract";
import { nameLikeness, normalizeName } from "../partner-match";

// Finds the partner place for the name that the merchant console sends.
// The console name and the NYC data name are often different:
// "RH Champagne & Caviar Bar" against "THE DINING ROOM / THE CHAMPAGNE & CAVIAR BAR AT RH GUESTHOUSE".
// So a place gets the better of two scores:
// - name likeness (letter pairs, 0 to 1), from lib/partner-match.ts.
// - word cover: the part of the typed words that are in the place name. It counts only with 2 or more shared words.
//   Then one short word such as "RH" cannot win.

export const RESOLVE_RULES = {
  /** The winner needs this score or more. */
  minScore: 0.6,
  /** The winner must beat the second place by this much. */
  minLead: 0.15,
  /** Word cover counts only with this many shared words. */
  minSharedWords: 2,
};

/** Words that tell nothing about which place it is. normalizeName already drops "the". */
const FILLER = new Set(["and", "at", "of", "a"]);

const words = (s: string) => new Set(normalizeName(s).split(" ").filter((w) => w && !FILLER.has(w)));

export function merchantScore(typed: string, placeName: string): number {
  const typedWords = words(typed);
  const placeWords = words(placeName);
  let shared = 0;
  for (const w of typedWords) if (placeWords.has(w)) shared++;
  const cover = shared >= RESOLVE_RULES.minSharedWords ? shared / typedWords.size : 0;
  return Math.max(nameLikeness(typed, placeName), cover);
}

export interface MerchantCandidate {
  id: string;
  name: string;
  score: number;
}

export type ResolveResult = { ok: true; place: Place } | { ok: false; candidates: MerchantCandidate[] };

/** Only a partner place can win. Returns the place, or no clear match with the top 3 candidates. */
export function resolveMerchant(name: string, places: Place[], partners: Pick<Partner, "place_id">[]): ResolveResult {
  const partnerIds = new Set(partners.map((p) => p.place_id));
  const ranked = places
    .filter((p) => partnerIds.has(p.id))
    .map((place) => ({ place, score: merchantScore(name, place.name) }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score);
  const [best, second] = ranked;
  const lead = best ? best.score - (second?.score ?? 0) : 0;
  if (best && best.score >= RESOLVE_RULES.minScore && lead >= RESOLVE_RULES.minLead) return { ok: true, place: best.place };
  return {
    ok: false,
    candidates: ranked.slice(0, 3).map((c) => ({ id: c.place.id, name: c.place.name, score: Math.round(c.score * 100) / 100 })),
  };
}
