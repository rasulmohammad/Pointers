import { randomBytes } from "node:crypto";
import type { Member } from "../contract";
import { WEB_MEMBER_HOME } from "../brain/repo";
import { SECTION_ORDER, SECTION_TITLES, type AccountView, type AgentContext, type ToolSnapshot } from "./types";

// Bilt accounts, sessions and MCP snapshots. Tables: netlify/database/migrations/0007_bilt_accounts.sql.
// One SQL version (repo-sql.ts) and one in-memory version (MemoryBiltRepo, for tests and FAKE mode).

/** Old shared demo member. New demo visitors each get their own id (newDemoMemberId). */
export const DEMO_MEMBER_ID = "web_demo";
/** The member that fake Bilt sign-in (FAKE_BILT, netlify dev only) creates. */
export const FAKE_MEMBER_ID = "web_bilt_fake-member";

/** A new demo member id for one visitor, so demo visitors never share a phone or a session. */
export const newDemoMemberId = (): string => `web_demo_${randomBytes(12).toString("base64url")}`;

export const isDemoMember = (id: string): boolean => id === DEMO_MEMBER_ID || id.startsWith("web_demo_");

/** Demo and fake members hold fixture data. The repo always marks them as simulated. */
export const isSimulatedMember = (id: string): boolean => isDemoMember(id) || id === FAKE_MEMBER_ID;
const DEMO_NAME = "Demo member";

export interface BiltAccountInput {
  member_id: string;
  bilt_sub: string;
  email: string | null;
  name: string | null;
  access_token_enc: string;
  refresh_token_enc: string | null;
  /** Epoch milliseconds. */
  access_expires_at: number;
  /** Epoch milliseconds, or null. */
  refresh_expires_at: number | null;
}

export interface StoredBiltAccount extends BiltAccountInput {
  /** ISO time, or null before the first sync. */
  last_synced_at: string | null;
}

export interface BiltRepo {
  /** Inserts a member row if none exists. Keeps phone and opt-in that /api/member saved. Marks the demo member simulated. */
  upsertMember(memberId: string): Promise<void>;
  upsertAccount(a: BiltAccountInput): Promise<void>;
  getAccount(memberId: string): Promise<StoredBiltAccount | null>;
  /** Returns a new session id: 32 random bytes in base64url. */
  createSession(memberId: string, ttlMs: number): Promise<string>;
  /** Returns null when the session is unknown or expired. */
  getSessionMember(sessionId: string, now?: number): Promise<string | null>;
  deleteSession(sessionId: string): Promise<void>;
  /** Log out: deletes every session of the member and the stored Bilt tokens. Keeps the member row and snapshots. */
  signOutMember(memberId: string): Promise<void>;
  /** Deletes stored Bilt tokens of members with no live session (a closed or crashed browser). */
  deleteOrphanAccounts(now?: number): Promise<void>;
  /** Deletes the member's snapshots, sessions and tokens, and clears the phone and text opt-in. Keeps the member row. */
  deleteMemberData(memberId: string): Promise<void>;
  /** Deletes the old snapshots of the member, saves the new ones and sets last_synced_at. */
  replaceSnapshots(memberId: string, snaps: ToolSnapshot[], syncedAt: string): Promise<void>;
  getSnapshots(memberId: string): Promise<ToolSnapshot[]>;
  /** Returns null when no member row exists. */
  getAccountView(memberId: string): Promise<AccountView | null>;
  /** Returns null when no member row exists. */
  getAgentContext(memberId: string): Promise<AgentContext | null>;
}

export const newSessionId = (): string => randomBytes(32).toString("base64url");

/** The data both repos read to build a view or an agent context. */
export interface ViewSource {
  member_id: string;
  simulated: boolean;
  account: { name: string | null; email: string | null; last_synced_at: string | null } | null;
  snaps: ToolSnapshot[];
}

function who(s: ViewSource) {
  const demo = isDemoMember(s.member_id);
  return {
    name: demo ? DEMO_NAME : (s.account?.name ?? null),
    email: demo ? null : (s.account?.email ?? null),
    // last_synced_at, else the newest fetched_at.
    synced_at:
      s.account?.last_synced_at ??
      s.snaps.reduce<string | null>((max, x) => (max == null || x.fetched_at > max ? x.fetched_at : max), null),
  };
}

export function buildAccountView(s: ViewSource): AccountView {
  const { name, email, synced_at } = who(s);
  const sections = SECTION_ORDER.map((id) => ({
    id,
    title: SECTION_TITLES[id],
    items: s.snaps.filter((x) => x.section === id),
  })).filter((sec) => sec.items.length > 0);
  return { member_id: s.member_id, name, email, simulated: s.simulated, synced_at, sections };
}

export function buildAgentContext(s: ViewSource): AgentContext {
  const { name, synced_at } = who(s);
  const data: Record<string, unknown> = {};
  for (const x of s.snaps) if (x.ok) data[x.tool] = x.data;
  return { member: { id: s.member_id, name, simulated: s.simulated }, synced_at, data };
}

export class MemoryBiltRepo implements BiltRepo {
  members = new Map<string, Member>();
  accounts = new Map<string, StoredBiltAccount>();
  sessions = new Map<string, { member_id: string; expires_at: number }>();
  snapshots = new Map<string, ToolSnapshot[]>();

  /** Throws like the SQL foreign key when the member row does not exist. */
  private need(memberId: string) {
    if (!this.members.has(memberId)) throw new Error("member row missing");
  }

  async upsertMember(memberId: string) {
    const old = this.members.get(memberId);
    if (old) {
      if (isSimulatedMember(memberId)) old.simulated = true;
      return;
    }
    this.members.set(memberId, {
      id: memberId,
      home_lat: WEB_MEMBER_HOME.lat,
      home_lng: WEB_MEMBER_HOME.lng,
      linked_card_ids: [],
      opted_in_texts: false,
      phone: null,
      simulated: isSimulatedMember(memberId),
    });
  }

  async upsertAccount(a: BiltAccountInput) {
    this.need(a.member_id);
    // bilt_sub is unique in SQL.
    for (const other of this.accounts.values()) {
      if (other.bilt_sub === a.bilt_sub && other.member_id !== a.member_id) throw new Error("bilt_sub taken");
    }
    const old = this.accounts.get(a.member_id);
    this.accounts.set(a.member_id, { ...a, last_synced_at: old?.last_synced_at ?? null });
  }

  async getAccount(memberId: string) {
    const a = this.accounts.get(memberId);
    return a ? { ...a } : null;
  }

  async createSession(memberId: string, ttlMs: number) {
    this.need(memberId);
    const id = newSessionId();
    this.sessions.set(id, { member_id: memberId, expires_at: Date.now() + ttlMs });
    return id;
  }

  async getSessionMember(sessionId: string, now = Date.now()) {
    const s = this.sessions.get(sessionId);
    return s && s.expires_at > now ? s.member_id : null;
  }

  async deleteSession(sessionId: string) {
    this.sessions.delete(sessionId);
  }

  async signOutMember(memberId: string) {
    for (const [id, s] of this.sessions) if (s.member_id === memberId) this.sessions.delete(id);
    this.accounts.delete(memberId);
  }

  async deleteOrphanAccounts(now = Date.now()) {
    for (const [id, s] of this.sessions) if (s.expires_at <= now) this.sessions.delete(id);
    const live = new Set([...this.sessions.values()].map((s) => s.member_id));
    for (const memberId of this.accounts.keys()) if (!live.has(memberId)) this.accounts.delete(memberId);
  }

  async deleteMemberData(memberId: string) {
    await this.signOutMember(memberId);
    this.snapshots.delete(memberId);
    const m = this.members.get(memberId);
    if (m) {
      m.phone = null;
      m.opted_in_texts = false;
    }
  }

  async replaceSnapshots(memberId: string, snaps: ToolSnapshot[], syncedAt: string) {
    this.need(memberId);
    // One row for each tool, like the primary key in SQL. The last one wins.
    this.snapshots.set(memberId, [...new Map(snaps.map((s) => [s.tool, { ...s }])).values()]);
    const a = this.accounts.get(memberId);
    if (a) a.last_synced_at = syncedAt;
  }

  async getSnapshots(memberId: string) {
    return [...(this.snapshots.get(memberId) ?? [])].sort((x, y) => (x.tool < y.tool ? -1 : x.tool > y.tool ? 1 : 0));
  }

  private async source(memberId: string): Promise<ViewSource | null> {
    const m = this.members.get(memberId);
    if (!m) return null;
    return {
      member_id: memberId,
      simulated: m.simulated,
      account: this.accounts.get(memberId) ?? null,
      snaps: await this.getSnapshots(memberId),
    };
  }

  async getAccountView(memberId: string) {
    const s = await this.source(memberId);
    return s ? buildAccountView(s) : null;
  }

  async getAgentContext(memberId: string) {
    const s = await this.source(memberId);
    return s ? buildAgentContext(s) : null;
  }
}
