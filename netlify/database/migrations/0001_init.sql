-- Shared schema for Netlify DB (Postgres).
-- Owner: Rasul. Must match lib/contract.ts. lib/contract.test.ts checks this.
-- Netlify applies this on deploy. Never edit it after it is applied: add a new migration.
-- Money is in US cents. IDs are text.

create table if not exists place (
  id text primary key,
  name text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  cuisine text,
  hours jsonb,
  health_grade text,
  source text not null
);

create table if not exists partner (
  place_id text primary key references place (id),
  bilt_points_rate double precision not null check (bilt_points_rate between 1 and 3),
  perk text,
  perk_value_cents integer not null default 0 check (perk_value_cents >= 0),
  accepts_bilt_cash boolean not null default false,
  confirmed boolean not null default false,
  source_url text
);

create table if not exists card (
  id text primary key,
  name text not null,
  earn_rates jsonb not null,
  source_url text
);

create table if not exists member (
  id text primary key,
  home_lat double precision not null,
  home_lng double precision not null,
  linked_card_ids text[] not null default '{}',
  opted_in_texts boolean not null default false,
  phone text,
  simulated boolean not null default true
);

create table if not exists visit (
  id text primary key,
  member_id text not null references member (id),
  place_id text not null references place (id),
  timestamp timestamptz not null,
  amount_cents integer not null check (amount_cents >= 0),
  simulated boolean not null default true
);

create table if not exists offer_rule (
  id text primary key,
  merchant_id text not null references place (id),
  target_group text not null
    check (target_group in ('lapsed_regular', 'new_neighbor', 'nearby_slow_hour', 'near_milestone')),
  offer_type text not null check (offer_type in ('free_item', 'bonus_points', 'discount')),
  offer_value text not null,
  offer_cost_cents integer not null check (offer_cost_cents >= 0),
  hours jsonb not null,
  daily_limit integer not null check (daily_limit >= 0),
  status text not null default 'active' check (status in ('active', 'paused')),
  created_at timestamptz not null default now()
);

create table if not exists offer (
  id text primary key,
  rule_id text not null references offer_rule (id),
  member_id text not null references member (id),
  sent_at timestamptz not null default now(),
  channel text not null check (channel in ('in_app', 'photon_text')),
  redeemed_at timestamptz,
  spend_cents integer check (spend_cents >= 0),
  simulated boolean not null default true
);

create table if not exists special (
  id text primary key,
  card_or_partner_id text not null,
  description text not null,
  starts timestamptz,
  ends timestamptz,
  source_url text
);

create index if not exists visit_place_idx on visit (place_id, timestamp);
create index if not exists visit_member_idx on visit (member_id);
create index if not exists offer_rule_merchant_idx on offer_rule (merchant_id);
create index if not exists offer_sent_idx on offer (rule_id, sent_at);
