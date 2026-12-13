import type { Member, Visit } from "../contract";
import { normalizePhone } from "../brain/photon";
import { DAY_MS } from "../brain/time";

/** Past customers are members with a visit in this many days before now. */
export const PAST_CUSTOMER_DAYS = 7;

export interface Recipient {
  member_id: string;
  /** E.164 form, like +12125550123. */
  phone: string;
  simulated: boolean;
}

/**
 * Members who visited this place in the last 7 days, opted in to texts and have a valid phone.
 * One entry for each phone. The newest visitor comes first.
 */
export function pastCustomers(visits: Visit[], members: Member[], placeId: string, now: Date): Recipient[] {
  const to = now.getTime();
  const from = to - PAST_CUSTOMER_DAYS * DAY_MS;
  const lastVisit = new Map<string, number>();
  for (const v of visits) {
    if (v.place_id !== placeId) continue;
    const t = new Date(v.timestamp).getTime();
    if (t < from || t > to) continue;
    lastVisit.set(v.member_id, Math.max(t, lastVisit.get(v.member_id) ?? 0));
  }
  const byId = new Map(members.map((m) => [m.id, m]));
  const phones = new Set<string>();
  const out: Recipient[] = [];
  for (const [id] of [...lastVisit].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    const m = byId.get(id);
    if (!m || !m.opted_in_texts || !m.phone) continue;
    const phone = normalizePhone(m.phone);
    if (!phone || phones.has(phone)) continue;
    phones.add(phone);
    out.push({ member_id: m.id, phone, simulated: m.simulated });
  }
  return out;
}
