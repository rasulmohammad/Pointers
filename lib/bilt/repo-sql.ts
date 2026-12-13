import { getDatabase } from "@netlify/database";
import { WEB_MEMBER_HOME } from "../brain/repo";
import { isSimulatedMember, buildAccountView, buildAgentContext, newSessionId, type BiltRepo, type StoredBiltAccount, type ViewSource } from "./repo";
import { SECTION_ORDER, type SectionId, type ToolSnapshot } from "./types";

// SQL version of the Bilt repo, on Netlify Database. Tables: netlify/database/migrations/0007_bilt_accounts.sql.
// The driver may give timestamps as Date or text, so every row goes through a mapper.
// jsonb is read as text (data::text) and parsed here, so a JSON string value is never parsed twice.

type Row = Record<string, unknown>;

const ms = (v: unknown): number => new Date(v as string | number | Date).getTime();
const iso = (v: unknown): string => new Date(v as string | number | Date).toISOString();
const isoOrNull = (v: unknown): string | null => (v == null ? null : iso(v));
const strOrNull = (v: unknown): string | null => (v == null ? null : String(v));

const account = (r: Row): StoredBiltAccount => ({
  member_id: String(r.member_id),
  bilt_sub: String(r.bilt_sub),
  email: strOrNull(r.email),
  name: strOrNull(r.name),
  access_token_enc: String(r.access_token_enc),
  refresh_token_enc: strOrNull(r.refresh_token_enc),
  access_expires_at: ms(r.access_expires_at),
  refresh_expires_at: r.refresh_expires_at == null ? null : ms(r.refresh_expires_at),
  last_synced_at: isoOrNull(r.last_synced_at),
});

const snapshot = (r: Row): ToolSnapshot => ({
  tool: String(r.tool),
  // An unknown section shows under "other", so the view never drops a row.
  section: SECTION_ORDER.includes(r.section as SectionId) ? (r.section as SectionId) : "other",
  ok: Boolean(r.ok),
  data: r.data_json == null ? null : (JSON.parse(String(r.data_json)) as unknown),
  error: strOrNull(r.error),
  fetched_at: iso(r.fetched_at),
});

export function createSqlBiltRepo(): BiltRepo {
  const { sql } = getDatabase();

  async function getSnapshots(memberId: string): Promise<ToolSnapshot[]> {
    const rows = await sql<Row>`select tool, section, ok, data::text as data_json, error, fetched_at
                                from bilt_snapshot where member_id = ${memberId} order by tool collate "C"`;
    return rows.map(snapshot);
  }

  async function source(memberId: string): Promise<ViewSource | null> {
    const rows = await sql<Row>`select m.simulated, a.member_id as account_id, a.name, a.email, a.last_synced_at
                                from member m left join bilt_account a on a.member_id = m.id
                                where m.id = ${memberId}`;
    const r = rows[0];
    if (!r) return null;
    return {
      member_id: memberId,
      simulated: Boolean(r.simulated),
      account:
        r.account_id == null
          ? null
          : { name: strOrNull(r.name), email: strOrNull(r.email), last_synced_at: isoOrNull(r.last_synced_at) },
      snaps: await getSnapshots(memberId),
    };
  }

  return {
    async upsertMember(memberId) {
      await sql`insert into member (id, home_lat, home_lng, linked_card_ids, opted_in_texts, phone, simulated)
                values (${memberId}, ${WEB_MEMBER_HOME.lat}, ${WEB_MEMBER_HOME.lng}, '{}', false, null,
                        ${isSimulatedMember(memberId)})
                on conflict (id) do update set simulated = member.simulated or excluded.simulated`;
    },

    async upsertAccount(a) {
      const accessExp = new Date(a.access_expires_at).toISOString();
      const refreshExp = a.refresh_expires_at == null ? null : new Date(a.refresh_expires_at).toISOString();
      await sql`insert into bilt_account (member_id, bilt_sub, email, name, access_token_enc, refresh_token_enc,
                                          access_expires_at, refresh_expires_at)
                values (${a.member_id}, ${a.bilt_sub}, ${a.email}, ${a.name}, ${a.access_token_enc},
                        ${a.refresh_token_enc}, ${accessExp}, ${refreshExp})
                on conflict (member_id) do update set
                  bilt_sub = excluded.bilt_sub, email = excluded.email, name = excluded.name,
                  access_token_enc = excluded.access_token_enc, refresh_token_enc = excluded.refresh_token_enc,
                  access_expires_at = excluded.access_expires_at, refresh_expires_at = excluded.refresh_expires_at,
                  updated_at = now()`;
    },

    async getAccount(memberId) {
      const rows = await sql<Row>`select member_id, bilt_sub, email, name, access_token_enc, refresh_token_enc,
                                         access_expires_at, refresh_expires_at, last_synced_at
                                  from bilt_account where member_id = ${memberId}`;
      return rows[0] ? account(rows[0]) : null;
    },

    async createSession(memberId, ttlMs) {
      const id = newSessionId();
      const expires = new Date(Date.now() + ttlMs).toISOString();
      await sql`insert into bilt_session (id, member_id, expires_at) values (${id}, ${memberId}, ${expires})`;
      return id;
    },

    async getSessionMember(sessionId, now = Date.now()) {
      const rows = await sql<Row>`select member_id from bilt_session
                                  where id = ${sessionId} and expires_at > ${new Date(now).toISOString()}`;
      return rows[0] ? String(rows[0].member_id) : null;
    },

    async deleteSession(sessionId) {
      await sql`delete from bilt_session where id = ${sessionId}`;
    },

    async signOutMember(memberId) {
      await sql`delete from bilt_session where member_id = ${memberId}`;
      await sql`delete from bilt_account where member_id = ${memberId}`;
    },

    async deleteMemberData(memberId) {
      await sql`delete from bilt_snapshot where member_id = ${memberId}`;
      await sql`delete from bilt_session where member_id = ${memberId}`;
      await sql`delete from bilt_account where member_id = ${memberId}`;
      await sql`update member set phone = null, opted_in_texts = false where id = ${memberId}`;
    },

    async deleteOrphanAccounts(now = Date.now()) {
      const at = new Date(now).toISOString();
      await sql`delete from bilt_session where expires_at <= ${at}`;
      await sql`delete from bilt_account a
                where not exists (select 1 from bilt_session s where s.member_id = a.member_id and s.expires_at > ${at})`;
    },

    async replaceSnapshots(memberId, snaps, syncedAt) {
      // One row for each tool, like the primary key. The last one wins.
      const unique = [...new Map(snaps.map((s) => [s.tool, s])).values()];
      const json = JSON.stringify(unique);
      // One statement, so the old and new rows never mix: upsert the new rows, delete the others, set the sync time.
      await sql`with input as (
                  select e->>'tool' as tool, e->>'section' as section, (e->>'ok')::boolean as ok,
                         nullif(e->'data', 'null'::jsonb) as data, e->>'error' as error,
                         (e->>'fetched_at')::timestamptz as fetched_at
                  from jsonb_array_elements(${json}::jsonb) as e
                ),
                upserted as (
                  insert into bilt_snapshot (member_id, tool, section, ok, data, error, fetched_at)
                  select ${memberId}, tool, section, ok, data, error, fetched_at from input
                  on conflict (member_id, tool) do update set
                    section = excluded.section, ok = excluded.ok, data = excluded.data,
                    error = excluded.error, fetched_at = excluded.fetched_at
                ),
                deleted as (
                  delete from bilt_snapshot
                  where member_id = ${memberId} and tool not in (select tool from input)
                )
                update bilt_account set last_synced_at = ${syncedAt} where member_id = ${memberId}`;
    },

    getSnapshots,

    async getAccountView(memberId) {
      const s = await source(memberId);
      return s ? buildAccountView(s) : null;
    },

    async getAgentContext(memberId) {
      const s = await source(memberId);
      return s ? buildAgentContext(s) : null;
    },
  };
}
