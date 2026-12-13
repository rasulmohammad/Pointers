import { getDatabase } from "@netlify/database";
import type { Member, Offer, OfferRule, Partner, Place, Visit } from "../contract";
import { WEB_MEMBER_HOME, type BrainRepo, type OfferWithRule } from "./repo";

// SQL version of the repo, on Netlify Database. Tables: netlify/database/migrations/0001_init.sql.
// The driver may give timestamps as Date or text, and counts as text, so every row goes through a mapper.

const iso = (v: unknown): string => new Date(v as string | number | Date).toISOString();
const isoOrNull = (v: unknown): string | null => (v == null ? null : iso(v));

type Row = Record<string, unknown>;

const member = (r: Row): Member => ({
  id: String(r.id),
  home_lat: Number(r.home_lat),
  home_lng: Number(r.home_lng),
  linked_card_ids: (r.linked_card_ids as string[] | null) ?? [],
  opted_in_texts: Boolean(r.opted_in_texts),
  phone: (r.phone as string | null) ?? null,
  simulated: Boolean(r.simulated),
});

const visit = (r: Row): Visit => ({
  id: String(r.id),
  member_id: String(r.member_id),
  place_id: String(r.place_id),
  timestamp: iso(r.timestamp),
  amount_cents: Number(r.amount_cents),
  simulated: Boolean(r.simulated),
});

const offer = (r: Row): Offer => ({
  id: String(r.id),
  rule_id: String(r.rule_id),
  member_id: String(r.member_id),
  sent_at: iso(r.sent_at),
  channel: r.channel as Offer["channel"],
  redeemed_at: isoOrNull(r.redeemed_at),
  spend_cents: r.spend_cents == null ? null : Number(r.spend_cents),
  simulated: Boolean(r.simulated),
});

const rule = (r: Row): OfferRule => ({
  id: String(r.id),
  merchant_id: String(r.merchant_id),
  target_group: r.target_group as OfferRule["target_group"],
  offer_type: r.offer_type as OfferRule["offer_type"],
  offer_value: String(r.offer_value),
  offer_cost_cents: Number(r.offer_cost_cents),
  hours: r.hours as OfferRule["hours"],
  daily_limit: Number(r.daily_limit),
  status: r.status as OfferRule["status"],
  created_at: iso(r.created_at),
});

/** Offer columns come with the rule columns prefixed by "r_". */
function offerWithRule(r: Row): OfferWithRule {
  const rr: Row = {};
  for (const [k, v] of Object.entries(r)) if (k.startsWith("r_")) rr[k.slice(2)] = v;
  return { offer: offer(r), rule: rule(rr) };
}

export function createSqlRepo(): BrainRepo {
  const { sql } = getDatabase();

  return {
    async getMember(id) {
      const rows = await sql<Row>`select id, home_lat, home_lng, linked_card_ids, opted_in_texts, phone, simulated
                                  from member where id = ${id}`;
      return rows[0] ? member(rows[0]) : null;
    },
    async getMemberByPhone(phone) {
      const rows = await sql<Row>`select id, home_lat, home_lng, linked_card_ids, opted_in_texts, phone, simulated
                                  from member where phone = ${phone} limit 1`;
      return rows[0] ? member(rows[0]) : null;
    },
    async listMembers() {
      const rows = await sql<Row>`select id, home_lat, home_lng, linked_card_ids, opted_in_texts, phone, simulated
                                  from member`;
      return rows.map(member);
    },
    async setOptedIn(memberId, optedIn) {
      await sql`update member set opted_in_texts = ${optedIn} where id = ${memberId}`;
    },
    async upsertMemberOptIn(r) {
      // One statement: clear this phone from other members, then insert or update this member.
      const rows = await sql<Row>`with cleared as (
                                    update member set phone = null, opted_in_texts = false
                                    where phone = ${r.phone} and id <> ${r.member_id}
                                  )
                                  insert into member (id, home_lat, home_lng, linked_card_ids, opted_in_texts, phone, simulated)
                                  values (${r.member_id}, ${WEB_MEMBER_HOME.lat}, ${WEB_MEMBER_HOME.lng}, '{}', ${r.opted_in_texts}, ${r.phone}, false)
                                  on conflict (id) do update set phone = excluded.phone, opted_in_texts = excluded.opted_in_texts
                                  returning id, home_lat, home_lng, linked_card_ids, opted_in_texts, phone, simulated`;
      return member(rows[0]!);
    },

    async getPlace(id) {
      const rows = await sql<Place>`select id, name, address, lat, lng, cuisine, hours, health_grade, source
                                    from place where id = ${id}`;
      return rows[0] ?? null;
    },
    async getPartner(placeId) {
      const rows = await sql<Partner>`select place_id, bilt_points_rate, perk, perk_value_cents, accepts_bilt_cash,
                                             confirmed, source_url from partner where place_id = ${placeId}`;
      return rows[0] ?? null;
    },
    async listPartnerPlaces() {
      return sql<Place>`select p.id, p.name, p.address, p.lat, p.lng, p.cuisine, p.hours, p.health_grade, p.source
                        from place p join partner pa on pa.place_id = p.id`;
    },

    async ensureRule(r) {
      await sql`insert into offer_rule (id, merchant_id, target_group, offer_type, offer_value, offer_cost_cents,
                                        hours, daily_limit, status, created_at)
                values (${r.id}, ${r.merchant_id}, ${r.target_group}, ${r.offer_type}, ${r.offer_value},
                        ${r.offer_cost_cents}, ${JSON.stringify(r.hours)}::jsonb, ${r.daily_limit}, ${r.status}, ${r.created_at})
                on conflict (id) do update set offer_type = excluded.offer_type, offer_value = excluded.offer_value,
                  offer_cost_cents = excluded.offer_cost_cents, hours = excluded.hours, daily_limit = excluded.daily_limit`;
    },

    async listActiveRules(merchantId) {
      const rows = await sql<Row>`select id, merchant_id, target_group, offer_type, offer_value, offer_cost_cents,
                                         hours, daily_limit, status, created_at
                                  from offer_rule where merchant_id = ${merchantId} and status = 'active'`;
      return rows.map(rule);
    },

    async listMemberVisits(memberId) {
      const rows = await sql<Row>`select id, member_id, place_id, timestamp, amount_cents, simulated
                                  from visit where member_id = ${memberId}`;
      return rows.map(visit);
    },
    async listPlaceVisits(placeId) {
      const rows = await sql<Row>`select id, member_id, place_id, timestamp, amount_cents, simulated
                                  from visit where place_id = ${placeId}`;
      return rows.map(visit);
    },
    async listAllVisits() {
      const rows = await sql<Row>`select id, member_id, place_id, timestamp, amount_cents, simulated from visit`;
      return rows.map(visit);
    },
    async insertVisit(v) {
      await sql`insert into visit (id, member_id, place_id, timestamp, amount_cents, simulated)
                values (${v.id}, ${v.member_id}, ${v.place_id}, ${v.timestamp}, ${v.amount_cents}, ${v.simulated})`;
    },

    async listMemberOffers(memberId) {
      const rows = await sql<Row>`select id, rule_id, member_id, sent_at, channel, redeemed_at, spend_cents, simulated
                                  from offer where member_id = ${memberId}`;
      return rows.map(offer);
    },
    async countSentByRule(ruleIds, fromIso, toIso) {
      if (ruleIds.length === 0) return {};
      const rows = await sql<Row>`select rule_id, count(*)::int as n from offer
                                  where rule_id = any(${ruleIds}) and sent_at >= ${fromIso} and sent_at < ${toIso}
                                  group by rule_id`;
      const out: Record<string, number> = {};
      for (const r of rows) out[String(r.rule_id)] = Number(r.n);
      return out;
    },
    async insertOffer(o) {
      await sql`insert into offer (id, rule_id, member_id, sent_at, channel, redeemed_at, spend_cents, simulated)
                values (${o.id}, ${o.rule_id}, ${o.member_id}, ${o.sent_at}, ${o.channel}, ${o.redeemed_at},
                        ${o.spend_cents}, ${o.simulated})`;
    },
    async setOfferChannel(offerId, channel) {
      await sql`update offer set channel = ${channel} where id = ${offerId}`;
    },
    async findOpenOffer(memberId, merchantId, sinceIso) {
      const rows = await sql<Row>`
        select o.id, o.rule_id, o.member_id, o.sent_at, o.channel, o.redeemed_at, o.spend_cents, o.simulated,
               r.id as r_id, r.merchant_id as r_merchant_id, r.target_group as r_target_group,
               r.offer_type as r_offer_type, r.offer_value as r_offer_value,
               r.offer_cost_cents as r_offer_cost_cents, r.hours as r_hours, r.daily_limit as r_daily_limit,
               r.status as r_status, r.created_at as r_created_at
        from offer o join offer_rule r on r.id = o.rule_id
        where o.member_id = ${memberId} and r.merchant_id = ${merchantId}
          and o.redeemed_at is null and o.sent_at >= ${sinceIso}
        order by o.sent_at desc limit 1`;
      return rows[0] ? offerWithRule(rows[0]) : null;
    },
    async findLatestTextOffer(memberId, sinceIso) {
      const rows = await sql<Row>`
        select o.id, o.rule_id, o.member_id, o.sent_at, o.channel, o.redeemed_at, o.spend_cents, o.simulated,
               r.id as r_id, r.merchant_id as r_merchant_id, r.target_group as r_target_group,
               r.offer_type as r_offer_type, r.offer_value as r_offer_value,
               r.offer_cost_cents as r_offer_cost_cents, r.hours as r_hours, r.daily_limit as r_daily_limit,
               r.status as r_status, r.created_at as r_created_at
        from offer o join offer_rule r on r.id = o.rule_id
        where o.member_id = ${memberId} and o.channel = 'photon_text' and o.sent_at >= ${sinceIso}
        order by o.sent_at desc limit 1`;
      return rows[0] ? offerWithRule(rows[0]) : null;
    },
    async markRedeemed(offerId, atIso, spendCents) {
      await sql`update offer set redeemed_at = ${atIso}, spend_cents = ${spendCents} where id = ${offerId}`;
    },
    async getOffer(offerId) {
      const rows = await sql<Row>`
        select o.id, o.rule_id, o.member_id, o.sent_at, o.channel, o.redeemed_at, o.spend_cents, o.simulated,
               r.id as r_id, r.merchant_id as r_merchant_id, r.target_group as r_target_group,
               r.offer_type as r_offer_type, r.offer_value as r_offer_value,
               r.offer_cost_cents as r_offer_cost_cents, r.hours as r_hours, r.daily_limit as r_daily_limit,
               r.status as r_status, r.created_at as r_created_at
        from offer o join offer_rule r on r.id = o.rule_id
        where o.id = ${offerId}`;
      return rows[0] ? offerWithRule(rows[0]) : null;
    },
    async listMerchantOffers(merchantId) {
      const rows = await sql<Row>`
        select o.id, o.rule_id, o.member_id, o.sent_at, o.channel, o.redeemed_at, o.spend_cents, o.simulated,
               r.id as r_id, r.merchant_id as r_merchant_id, r.target_group as r_target_group,
               r.offer_type as r_offer_type, r.offer_value as r_offer_value,
               r.offer_cost_cents as r_offer_cost_cents, r.hours as r_hours, r.daily_limit as r_daily_limit,
               r.status as r_status, r.created_at as r_created_at
        from offer o join offer_rule r on r.id = o.rule_id
        where r.merchant_id = ${merchantId}`;
      return rows.map(offerWithRule);
    },
  };
}
