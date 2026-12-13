import type { Member, MemberOptInRequest, Offer, OfferRule, Partner, Place, Visit } from "../contract";

/** An offer with the rule it came from. Used for results and for a YES reply. */
export interface OfferWithRule {
  offer: Offer;
  rule: OfferRule;
}

/** Everything the brain reads and writes. One SQL version and one in-memory version. */
export interface BrainRepo {
  getMember(id: string): Promise<Member | null>;
  getMemberByPhone(phone: string): Promise<Member | null>;
  listMembers(): Promise<Member[]>;
  setOptedIn(memberId: string, optedIn: boolean): Promise<void>;
  /**
   * Creates or updates a web member with its phone and text opt-in. The caller validates the request.
   * One phone belongs to one member: other members with the same phone lose it and their opt-in.
   * Then a STOP reply always finds the member that gets the texts.
   */
  upsertMemberOptIn(r: MemberOptInRequest): Promise<Member>;

  getPlace(id: string): Promise<Place | null>;
  getPartner(placeId: string): Promise<Partner | null>;
  /** Every place that is a Bilt partner. Used to find a merchant by name. */
  listPartnerPlaces(): Promise<Place[]>;

  listActiveRules(merchantId: string): Promise<OfferRule[]>;
  /**
   * Saves a rule once. Used for the Bilt partner points rule and the merchant blast rule.
   * A second call updates the offer terms, hours and daily limit. The status stays.
   */
  ensureRule(r: OfferRule): Promise<void>;

  listMemberVisits(memberId: string): Promise<Visit[]>;
  listPlaceVisits(placeId: string): Promise<Visit[]>;
  listAllVisits(): Promise<Visit[]>;
  insertVisit(v: Visit): Promise<void>;

  listMemberOffers(memberId: string): Promise<Offer[]>;
  /** Offers sent from `fromIso` up to (not including) `toIso`, counted for each rule ID. */
  countSentByRule(ruleIds: string[], fromIso: string, toIso: string): Promise<Record<string, number>>;
  insertOffer(o: Offer): Promise<void>;
  setOfferChannel(offerId: string, channel: Offer["channel"]): Promise<void>;
  /** The newest offer of this member at this merchant that is sent after `sinceIso` and not redeemed. */
  findOpenOffer(memberId: string, merchantId: string, sinceIso: string): Promise<OfferWithRule | null>;
  /** The newest text offer of this member sent after `sinceIso`. */
  findLatestTextOffer(memberId: string, sinceIso: string): Promise<OfferWithRule | null>;
  markRedeemed(offerId: string, atIso: string, spendCents: number): Promise<void>;
  /** One offer with its rule, or null. Used by the order-ahead page. */
  getOffer(offerId: string): Promise<OfferWithRule | null>;
  listMerchantOffers(merchantId: string): Promise<OfferWithRule[]>;
}

export interface MemorySeed {
  members?: Member[];
  places?: Place[];
  partners?: Partner[];
  rules?: OfferRule[];
  visits?: Visit[];
  offers?: Offer[];
}

/** Home point for new web members: the demo member home (netlify/database/migrations/0006_demo_member.sql). */
export const WEB_MEMBER_HOME = { lat: 40.7345, lng: -74.0035 } as const;

const byTimeDesc = (a: Offer, b: Offer) => b.sent_at.localeCompare(a.sent_at);

/** In-memory repo for tests. Not for production: it forgets everything on restart. */
export class MemoryRepo implements BrainRepo {
  members: Member[];
  places: Place[];
  partners: Partner[];
  rules: OfferRule[];
  visits: Visit[];
  offers: Offer[];

  constructor(seed: MemorySeed = {}) {
    this.members = seed.members ?? [];
    this.places = seed.places ?? [];
    this.partners = seed.partners ?? [];
    this.rules = seed.rules ?? [];
    this.visits = seed.visits ?? [];
    this.offers = seed.offers ?? [];
  }

  async getMember(id: string) {
    return this.members.find((m) => m.id === id) ?? null;
  }
  async getMemberByPhone(phone: string) {
    return this.members.find((m) => m.phone === phone) ?? null;
  }
  async listMembers() {
    return [...this.members];
  }
  async setOptedIn(memberId: string, optedIn: boolean) {
    const m = this.members.find((x) => x.id === memberId);
    if (m) m.opted_in_texts = optedIn;
  }
  async upsertMemberOptIn(r: MemberOptInRequest) {
    for (const o of this.members) {
      if (r.phone !== null && o.phone === r.phone && o.id !== r.member_id) {
        o.phone = null;
        o.opted_in_texts = false;
      }
    }
    let m = this.members.find((x) => x.id === r.member_id);
    if (m) {
      m.phone = r.phone;
      m.opted_in_texts = r.opted_in_texts;
    } else {
      m = {
        id: r.member_id,
        home_lat: WEB_MEMBER_HOME.lat,
        home_lng: WEB_MEMBER_HOME.lng,
        linked_card_ids: [],
        opted_in_texts: r.opted_in_texts,
        phone: r.phone,
        simulated: false,
      };
      this.members.push(m);
    }
    return { ...m, linked_card_ids: [...m.linked_card_ids] };
  }
  async getPlace(id: string) {
    return this.places.find((p) => p.id === id) ?? null;
  }
  async getPartner(placeId: string) {
    return this.partners.find((p) => p.place_id === placeId) ?? null;
  }
  async listPartnerPlaces() {
    const ids = new Set(this.partners.map((p) => p.place_id));
    return this.places.filter((p) => ids.has(p.id));
  }
  async listActiveRules(merchantId: string) {
    return this.rules.filter((r) => r.merchant_id === merchantId && r.status === "active");
  }
  async ensureRule(r: OfferRule) {
    this.rules = [...this.rules.filter((x) => x.id !== r.id), r];
  }
  async listMemberVisits(memberId: string) {
    return this.visits.filter((v) => v.member_id === memberId);
  }
  async listPlaceVisits(placeId: string) {
    return this.visits.filter((v) => v.place_id === placeId);
  }
  async listAllVisits() {
    return [...this.visits];
  }
  async insertVisit(v: Visit) {
    this.visits.push(v);
  }
  async listMemberOffers(memberId: string) {
    return this.offers.filter((o) => o.member_id === memberId);
  }
  async countSentByRule(ruleIds: string[], fromIso: string, toIso: string) {
    const out: Record<string, number> = {};
    const from = new Date(fromIso).getTime();
    const to = new Date(toIso).getTime();
    for (const o of this.offers) {
      const t = new Date(o.sent_at).getTime();
      if (ruleIds.includes(o.rule_id) && t >= from && t < to) out[o.rule_id] = (out[o.rule_id] ?? 0) + 1;
    }
    return out;
  }
  async insertOffer(o: Offer) {
    this.offers.push(o);
  }
  async setOfferChannel(offerId: string, channel: Offer["channel"]) {
    const o = this.offers.find((x) => x.id === offerId);
    if (o) o.channel = channel;
  }
  private withRule(o: Offer): OfferWithRule | null {
    const rule = this.rules.find((r) => r.id === o.rule_id);
    return rule ? { offer: o, rule } : null;
  }
  async findOpenOffer(memberId: string, merchantId: string, sinceIso: string) {
    const list = this.offers
      .filter((o) => o.member_id === memberId && !o.redeemed_at && o.sent_at >= sinceIso)
      .sort(byTimeDesc);
    for (const o of list) {
      const x = this.withRule(o);
      if (x && x.rule.merchant_id === merchantId) return x;
    }
    return null;
  }
  async findLatestTextOffer(memberId: string, sinceIso: string) {
    const list = this.offers
      .filter((o) => o.member_id === memberId && o.channel === "photon_text" && o.sent_at >= sinceIso)
      .sort(byTimeDesc);
    for (const o of list) {
      const x = this.withRule(o);
      if (x) return x;
    }
    return null;
  }
  async markRedeemed(offerId: string, atIso: string, spendCents: number) {
    const o = this.offers.find((x) => x.id === offerId);
    if (o) {
      o.redeemed_at = atIso;
      o.spend_cents = spendCents;
    }
  }
  async getOffer(offerId: string) {
    const o = this.offers.find((x) => x.id === offerId);
    return o ? this.withRule(o) : null;
  }
  async listMerchantOffers(merchantId: string) {
    const out: OfferWithRule[] = [];
    for (const o of this.offers) {
      const x = this.withRule(o);
      if (x && x.rule.merchant_id === merchantId) out.push(x);
    }
    return out;
  }
}
