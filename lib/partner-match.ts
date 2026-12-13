// Matches a partner list (CSV) to places from NYC Open Data.
// Never invents a reward: rows with no points rate go to review.

import type { Partner, Place } from "./contract";

export interface PartnerRow {
  name: string;
  address?: string;
  bilt_points_rate?: string;
  perk?: string;
  perk_value_cents?: string;
  accepts_bilt_cash?: string;
  confirmed?: string;
  source_url?: string;
  /** Forces a match by hand. */
  place_id?: string;
}

export type MatchStatus = "matched" | "review" | "no_match";

export interface Candidate {
  place: Place;
  score: number;
  sameAddress: boolean;
}

export interface MatchResult {
  row: PartnerRow;
  status: MatchStatus;
  /** Why the row has this status. */
  note: string;
  place: Place | null;
  candidates: Candidate[];
  /** Only for matched rows that have a valid rate. */
  partner: Partner | null;
}

// ---------- CSV ----------

/** Parses CSV with a header row. Handles quoted fields, "" inside quotes, and CRLF. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const [header, ...body] = rows.filter((r) => r.some((f) => f.trim() !== ""));
  if (!header) return [];
  const keys = header.map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

// ---------- Normalizing ----------

const NAME_STOP = new Set(["the", "restaurant", "nyc", "inc", "llc", "ny"]);

export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !NAME_STOP.has(w))
    .join(" ");
}

const STREET_WORDS: Record<string, string> = {
  w: "west", e: "east", n: "north", s: "south",
  st: "street", str: "street", ave: "avenue", av: "avenue", pl: "place", blvd: "boulevard",
  rd: "road", dr: "drive", ln: "lane", sq: "square", pkwy: "parkway",
  first: "1", second: "2", third: "3", fourth: "4", fifth: "5", sixth: "6",
  seventh: "7", eighth: "8", ninth: "9", tenth: "10", eleventh: "11", twelfth: "12",
};

/** "75 9th Ave, New York, NY 10011" becomes { number: "75", street: "9 avenue" }. */
export function normalizeAddress(s: string): { number: string; street: string } | null {
  const first = s.split(",")[0]
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\b(\d+)(st|nd|rd|th)\b/g, "$1")
    .replace(/[^a-z0-9-]+/g, " ")
    .trim();
  const m = first.match(/^(\d+[a-z]?(?:-\d+)?)\s+(.+)$/);
  if (!m) return null;
  const street = m[2]
    .split(" ")
    .map((w) => STREET_WORDS[w] ?? w)
    .join(" ");
  return { number: m[1], street };
}

// ---------- Scoring ----------

function bigrams(s: string): string[] {
  const t = s.replace(/ /g, "");
  const out: string[] = [];
  for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2));
  return out;
}

/** Dice likeness of two normalized names, 0 to 1. */
export function nameLikeness(a: string, b: string): number {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ba = bigrams(na);
  const bb = bigrams(nb);
  if (ba.length === 0 || bb.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const g of bb) counts.set(g, (counts.get(g) ?? 0) + 1);
  let hits = 0;
  for (const g of ba) {
    const n = counts.get(g) ?? 0;
    if (n > 0) {
      hits++;
      counts.set(g, n - 1);
    }
  }
  return (2 * hits) / (ba.length + bb.length);
}

function sameAddress(a: string | undefined, b: string): boolean {
  if (!a) return false;
  const x = normalizeAddress(a);
  const y = normalizeAddress(b);
  return !!x && !!y && x.number === y.number && x.street === y.street;
}

export const MATCH_RULES = {
  /** Name likeness needed when the address is the same. */
  withAddress: 0.5,
  /** Name likeness needed with no address match. */
  nameOnly: 0.9,
  /** The best name-only score must beat the second best by this much. */
  nameOnlyLead: 0.1,
  /** Below this name likeness, with no address match, the row is "no match". */
  review: 0.6,
};

export function candidatesFor(row: PartnerRow, places: Place[], top = 3): Candidate[] {
  return places
    .map((place) => {
      const same = sameAddress(row.address, place.address);
      const likeness = nameLikeness(row.name, place.name);
      return { place, score: likeness + (same ? 0.5 : 0), sameAddress: same, likeness };
    })
    .filter((c) => c.likeness > 0.3 || c.sameAddress)
    .sort((a, b) => b.score - a.score)
    .slice(0, top)
    .map(({ place, score, sameAddress }) => ({ place, score: Math.round(score * 100) / 100, sameAddress }));
}

// ---------- Rows to partners ----------

const yes = (s: string | undefined) => /^(y|yes|true|1)$/i.test((s ?? "").trim());

function toPartner(row: PartnerRow, place: Place): { partner: Partner | null; problem: string | null } {
  const rate = Number(row.bilt_points_rate);
  if (!row.bilt_points_rate || !Number.isFinite(rate)) return { partner: null, problem: "no bilt_points_rate" };
  if (rate < 1 || rate > 10) return { partner: null, problem: `bilt_points_rate ${rate} is not 1 to 10` };
  const perkValue = row.perk_value_cents ? Number(row.perk_value_cents) : 0;
  if (!Number.isInteger(perkValue) || perkValue < 0)
    return { partner: null, problem: "perk_value_cents must be a whole number, 0 or more" };
  return {
    problem: null,
    partner: {
      place_id: place.id,
      bilt_points_rate: rate,
      perk: row.perk || null,
      perk_value_cents: perkValue,
      accepts_bilt_cash: yes(row.accepts_bilt_cash),
      confirmed: yes(row.confirmed),
      source_url: row.source_url || null,
    },
  };
}

function finish(row: PartnerRow, place: Place, note: string, candidates: Candidate[]): MatchResult {
  const { partner, problem } = toPartner(row, place);
  if (problem) return { row, status: "review", note: `matched to ${place.name}, but ${problem}`, place, candidates, partner: null };
  return { row, status: "matched", note, place, candidates, partner };
}

export function matchPartner(row: PartnerRow, places: Place[]): MatchResult {
  if (row.place_id) {
    const place = places.find((p) => p.id === row.place_id);
    if (!place) return { row, status: "review", note: `place_id ${row.place_id} is not a known place`, place: null, candidates: [], partner: null };
    return finish(row, place, "place_id given by hand", []);
  }

  const candidates = candidatesFor(row, places);
  const [best, second] = candidates;
  if (!best) return { row, status: "no_match", note: "no place with a similar name or the same address", place: null, candidates, partner: null };

  const likeness = best.score - (best.sameAddress ? 0.5 : 0);
  if (best.sameAddress && likeness >= MATCH_RULES.withAddress) {
    return finish(row, best.place, `same address, name likeness ${likeness.toFixed(2)}`, candidates);
  }
  if (!best.sameAddress && likeness < MATCH_RULES.review) {
    return { row, status: "no_match", note: "no place with a close name or the same address. Is it in ZIP 10011 or 10014?", place: null, candidates, partner: null };
  }
  const lead = second ? best.score - second.score : 1;
  if (likeness >= MATCH_RULES.nameOnly && lead >= MATCH_RULES.nameOnlyLead) {
    return finish(row, best.place, `name only, likeness ${likeness.toFixed(2)}`, candidates);
  }
  const why =
    likeness >= MATCH_RULES.nameOnly
      ? "two or more places have this name. Add place_id or a full address"
      : "not sure. Pick one and add its place_id";
  return { row, status: "review", note: why, place: null, candidates, partner: null };
}

/** Matches every row. Two rows that match the same place: the second goes to review. */
export function matchAll(rows: PartnerRow[], places: Place[]): MatchResult[] {
  const used = new Set<string>();
  return rows.map((row) => {
    const r = matchPartner(row, places);
    if (r.place && used.has(r.place.id)) {
      return { ...r, status: "review" as const, note: `${r.place.id} is already matched by an earlier row`, partner: null };
    }
    if (r.place && r.status === "matched") used.add(r.place.id);
    return r;
  });
}

// ---------- Output ----------

const sqlText = (s: string | null) => (s === null ? "null" : `'${s.replace(/'/g, "''")}'`);

export function partnersToSql(partners: Partner[]): string {
  if (partners.length === 0) return "";
  const values = partners.map(
    (p) =>
      `(${[sqlText(p.place_id), p.bilt_points_rate, sqlText(p.perk), p.perk_value_cents, p.accepts_bilt_cash, p.confirmed, sqlText(p.source_url)].join(", ")})`,
  );
  return (
    "insert into partner (place_id, bilt_points_rate, perk, perk_value_cents, accepts_bilt_cash, confirmed, source_url) values\n" +
    values.join(",\n") +
    "\non conflict (place_id) do nothing;\n"
  );
}

export function reviewMarkdown(results: MatchResult[]): string {
  const count = (s: MatchStatus) => results.filter((r) => r.status === s).length;
  const lines = [
    "# Partner review",
    "",
    `Matched: ${count("matched")}. Review: ${count("review")}. No match: ${count("no_match")}.`,
    "",
    "Fix a row: add the right `place_id` column in the CSV, then run the script again.",
    "",
  ];
  for (const status of ["review", "no_match", "matched"] as const) {
    const group = results.filter((r) => r.status === status);
    if (group.length === 0) continue;
    lines.push(`## ${status === "no_match" ? "No match" : status === "review" ? "Review" : "Matched"}`, "");
    for (const r of group) {
      lines.push(`- **${r.row.name}**${r.row.address ? ` (${r.row.address})` : ""}: ${r.note}`);
      if (r.place && r.status === "matched") {
        lines.push(`  - ${r.place.id}: ${r.place.name}, ${r.place.address}. Confirmed: ${r.partner?.confirmed ? "yes" : "no (shows as estimated)"}`);
      } else {
        for (const c of r.candidates) {
          lines.push(`  - candidate ${c.place.id}: ${c.place.name}, ${c.place.address} (score ${c.score}${c.sameAddress ? ", same address" : ""})`);
        }
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}
