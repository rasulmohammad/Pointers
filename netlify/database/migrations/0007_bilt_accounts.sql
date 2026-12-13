-- Sign in with Bilt. One Bilt account for each member, server sessions, and saved Bilt MCP results.
-- The server encrypts tokens before it saves them in bilt_account. lib/bilt/repo-sql.ts reads and writes these tables.

create table if not exists bilt_account (
  member_id text primary key references member (id),
  bilt_sub text not null unique,
  email text,
  name text,
  access_token_enc text not null,
  refresh_token_enc text,
  access_expires_at timestamptz not null,
  refresh_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz
);

create table if not exists bilt_session (
  id text primary key,
  member_id text not null references member (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists bilt_session_member_id_idx on bilt_session (member_id);

-- One row for each read-only tool. A sync replaces all rows for the member.
create table if not exists bilt_snapshot (
  member_id text not null references member (id),
  tool text not null,
  section text not null,
  ok boolean not null,
  data jsonb,
  error text,
  fetched_at timestamptz not null,
  primary key (member_id, tool)
);
