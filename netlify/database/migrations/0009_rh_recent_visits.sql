-- Demo seed data for the merchant blast (POST /api/merchant/blast, lib/merchant-blast).
-- RH Guesthouse (nyc-50102230) has no simulated visits. The blast texts customers of the last 7 days.
-- This gives each real member with a phone and text opt-in one visit at RH, 1 day before the deploy.
-- Netlify Database runs this file once, at the deploy that adds it. Members who sign up later get no visit.
-- The visits are marked simulated. A second run adds nothing (on conflict do nothing).
insert into visit (id, member_id, place_id, timestamp, amount_cents, simulated)
select 'seed-rh-' || m.id, m.id, 'nyc-50102230', now() - interval '1 day', 6000, true
from member m
where m.simulated = false and m.opted_in_texts = true and m.phone is not null
on conflict (id) do nothing;

-- One blast offer for each member and blast rule. Two blasts at the same time then cannot text a member twice.
-- lib/merchant-blast/blast.ts skips a member when this index refuses the offer row.
create unique index if not exists offer_autopilot_once on offer (rule_id, member_id)
where rule_id like 'autopilot\_%';
