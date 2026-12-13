import type { Member, Place, TargetGroup, Visit } from "../contract";
import { WALK_RADIUS_M } from "./assumptions";
import { haversineM } from "./geo";
import type { MerchantStats } from "./stats";
import { DAY_MS } from "./time";

// Groups come from behavior only: visits, timing and distance.
// They never use protected traits. docs/DESIGN.md, "Privacy and fairness".

const REGULAR_MIN_VISITS = 3;
const REGULAR_WINDOW_DAYS = 120;
const LAPSED_AFTER_DAYS = 21;
/** A member one visit short of every fifth visit is near a milestone. */
const MILESTONE_EVERY = 5;

export interface GroupInput {
  member: Member;
  /** All visits of this member, any place. */
  visits: Visit[];
  place: Place;
  stats: MerchantStats;
  now: Date;
}

export function memberGroups({ member, visits, place, stats, now }: GroupInput): TargetGroup[] {
  const here = visits.filter((v) => v.place_id === place.id);
  const walk = haversineM(member.home_lat, member.home_lng, place.lat, place.lng) <= WALK_RADIUS_M;
  const out: TargetGroup[] = [];

  const windowStart = now.getTime() - REGULAR_WINDOW_DAYS * DAY_MS;
  const inWindow = here.filter((v) => new Date(v.timestamp).getTime() >= windowStart);
  const last = here.reduce((m, v) => Math.max(m, new Date(v.timestamp).getTime()), 0);
  const lapsed =
    inWindow.length >= REGULAR_MIN_VISITS && last > 0 && now.getTime() - last >= LAPSED_AFTER_DAYS * DAY_MS;
  if (lapsed) out.push("lapsed_regular");

  if (walk && here.length === 0) out.push("new_neighbor");
  if (walk && here.length >= 1 && !lapsed && stats.slowHours.length > 0) out.push("nearby_slow_hour");
  if (here.length > 0 && here.length % MILESTONE_EVERY === MILESTONE_EVERY - 1) out.push("near_milestone");
  return out;
}
