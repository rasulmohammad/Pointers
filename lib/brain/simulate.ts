import type { Member, Place, Visit } from "../contract";

// Simulated members and visits for the demo. Every row has simulated = true.
// docs/DESIGN.md: "200 simulated members and 6 months of visits". Guess: the shapes are invented.
// No imports of other project files at run time, so `node scripts/make-simulated-migration.ts` can run it.

/** Demo area (chelsea-west-village). Guess: a box around Chelsea Market and the West Village. */
export const AREA_BOX = { minLat: 40.726, maxLat: 40.75, minLng: -74.012, maxLng: -73.994 };

export const SIM_END = "2026-12-11T12:00:00Z";
export const SIM_DAYS = 180;

export interface SimWorld {
  members: Member[];
  visits: Visit[];
  /** The places that most members have a habit at. The merchant demo uses these. */
  anchorIds: string[];
}

export interface SimOptions {
  seed?: number;
  members?: number;
  anchors?: number;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** New York time to UTC. Summer time in 2026: 8 Mar to 1 Nov. Good enough for 2026 data. */
function nyToUtc(ms: number, hour: number, minute: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const day = Date.UTC(y, d.getUTCMonth(), d.getUTCDate());
  const dst = day >= Date.UTC(2026, 2, 8) && day < Date.UTC(2026, 10, 1);
  return new Date(day + (hour + (dst ? 4 : 5)) * 3_600_000 + minute * 60_000).toISOString();
}

const pad = (n: number, w: number) => String(n).padStart(w, "0");
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

type Archetype = "regular" | "weekend" | "lapsed" | "new" | "casual";
const PLAN: [Archetype, number][] = [
  ["regular", 0.3],
  ["weekend", 0.15],
  ["lapsed", 0.2],
  ["new", 0.15],
  ["casual", 0.2],
];

export function generateWorld(places: Place[], opts: SimOptions = {}): SimWorld {
  const rnd = mulberry32(opts.seed ?? 20261211);
  const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
  const total = opts.members ?? 200;
  const anchorCount = opts.anchors ?? 6;

  const inBox = places
    .filter((p) => p.lat >= AREA_BOX.minLat && p.lat <= AREA_BOX.maxLat && p.lng >= AREA_BOX.minLng && p.lng <= AREA_BOX.maxLng)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (inBox.length < anchorCount + 10) throw new Error("not enough places in the demo area");
  // Anchors: places with a cuisine, spread across the sorted list.
  const named = inBox.filter((p) => p.cuisine);
  const step = Math.floor(named.length / anchorCount);
  const anchors = Array.from({ length: anchorCount }, (_, i) => named[i * step]!);
  const others = inBox.filter((p) => !anchors.includes(p));

  const endMs = new Date(SIM_END).getTime();
  const startMs = endMs - SIM_DAYS * 86_400_000;
  const avgCheck = new Map<string, number>();
  for (const p of inBox) avgCheck.set(p.id, int(900, 6500));

  const members: Member[] = [];
  const visits: Visit[] = [];
  let vn = 0;
  const addVisit = (memberId: string, place: Place, dayMs: number, hour: number) => {
    const base = avgCheck.get(place.id)!;
    visits.push({
      id: `sim-v${pad(++vn, 5)}`,
      member_id: memberId,
      place_id: place.id,
      timestamp: nyToUtc(dayMs, hour, int(0, 59)),
      amount_cents: Math.round(base * (0.7 + rnd() * 0.6)),
      simulated: true,
    });
  };
  // Busy hours: lunch and dinner. Afternoons stay slow, so slow-hour groups exist.
  const mealHour = () => (rnd() < 0.5 ? int(12, 13) : int(18, 20));
  const near = (p: Place, meters: number) => {
    const r = meters * Math.sqrt(rnd());
    const a = rnd() * 2 * Math.PI;
    return { lat: p.lat + (r * Math.cos(a)) / 111_000, lng: p.lng + (r * Math.sin(a)) / (111_000 * Math.cos((p.lat * Math.PI) / 180)) };
  };

  let index = 0;
  for (const [kind, share] of PLAN) {
    const count = kind === "casual" ? total - members.length : Math.round(total * share);
    for (let k = 0; k < count; k++, index++) {
      const id = `sim-m${pad(index + 1, 3)}`;
      const fav = anchors[index % anchors.length]!;
      const home = kind === "casual" ? { lat: AREA_BOX.minLat + rnd() * (AREA_BOX.maxLat - AREA_BOX.minLat), lng: AREA_BOX.minLng + rnd() * (AREA_BOX.maxLng - AREA_BOX.minLng) } : near(fav, 600);
      members.push({
        id,
        home_lat: round6(home.lat),
        home_lng: round6(home.lng),
        linked_card_ids: [],
        opted_in_texts: rnd() < 0.4,
        phone: null,
        simulated: true,
      });

      if (kind === "regular" || kind === "lapsed") {
        // Lapsed members stop 25 to 60 days before the end. Regulars keep going.
        const stop = kind === "lapsed" ? endMs - int(25, 60) * 86_400_000 : endMs - int(0, 5) * 86_400_000;
        for (let t = startMs + int(0, 6) * 86_400_000; t <= stop; t += int(5, 9) * 86_400_000) addVisit(id, fav, t, mealHour());
      } else if (kind === "weekend") {
        for (let t = startMs; t <= endMs; t += 86_400_000) {
          const dow = new Date(t).getUTCDay();
          if ((dow === 6 || dow === 0) && rnd() < 0.5) addVisit(id, fav, t, int(10, 14));
        }
      } else if (kind === "new") {
        // Lives near an anchor, has never been there. Visits a few other places.
        for (let n = int(3, 8); n > 0; n--) addVisit(id, others[int(0, others.length - 1)]!, startMs + rnd() * (endMs - startMs), mealHour());
      } else {
        for (let n = int(4, 12); n > 0; n--) addVisit(id, inBox[int(0, inBox.length - 1)]!, startMs + rnd() * (endMs - startMs), mealHour());
      }
    }
  }
  visits.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  visits.forEach((v, i) => (v.id = `sim-v${pad(i + 1, 5)}`));
  return { members, visits, anchorIds: anchors.map((a) => a.id) };
}

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** SQL for the simulated rows. Safe to run twice: `on conflict do nothing`. */
export function worldToSql(w: SimWorld): string {
  const out: string[] = [];
  const memberRows = w.members.map(
    (m) => `(${q(m.id)}, ${m.home_lat}, ${m.home_lng}, '{}', ${m.opted_in_texts}, null, true)`,
  );
  out.push(
    `insert into member (id, home_lat, home_lng, linked_card_ids, opted_in_texts, phone, simulated) values\n${memberRows.join(",\n")}\non conflict (id) do nothing;`,
  );
  for (let i = 0; i < w.visits.length; i += 250) {
    const rows = w.visits
      .slice(i, i + 250)
      .map((v) => `(${q(v.id)}, ${q(v.member_id)}, ${q(v.place_id)}, ${q(v.timestamp)}, ${v.amount_cents}, true)`);
    out.push(
      `insert into visit (id, member_id, place_id, timestamp, amount_cents, simulated) values\n${rows.join(",\n")}\non conflict (id) do nothing;`,
    );
  }
  return out.join("\n\n") + "\n";
}
