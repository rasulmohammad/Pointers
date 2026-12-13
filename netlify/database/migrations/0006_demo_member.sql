-- Demo member "m1". The member app sends this ID (src/member/useNudges.ts, DEMO_MEMBER_ID).
-- Without this row, POST /api/event returns 404 for every nudge when FAKE_PLACES=false.
-- Simulated, no phone, no text opt-in. Home is in the West Village, near Charles Street.
-- Visits make m1 a lapsed regular near a milestone at 3 demo anchor places,
-- and a recent visitor at 2 more. Checked by lib/brain/demo-member.test.ts.

insert into member (id, home_lat, home_lng, linked_card_ids, opted_in_texts, phone, simulated) values
('m1', 40.734500, -74.003500, '{}', false, null, true)
on conflict (id) do nothing;

insert into visit (id, member_id, place_id, timestamp, amount_cents, simulated) values
-- SEVILLA: 4 visits, last one more than 21 days ago.
('demo-v01', 'm1', 'nyc-40364439', '2026-10-16T23:30:00.000Z', 6200, true),
('demo-v02', 'm1', 'nyc-40364439', '2026-10-30T23:45:00.000Z', 5800, true),
('demo-v03', 'm1', 'nyc-40364439', '2026-11-08T00:10:00.000Z', 7100, true),
('demo-v04', 'm1', 'nyc-40364439', '2026-11-14T23:20:00.000Z', 6400, true),
-- MEME MEDITERRANEAN: 4 visits, last one more than 21 days ago.
('demo-v05', 'm1', 'nyc-41471053', '2026-10-12T17:15:00.000Z', 2600, true),
('demo-v06', 'm1', 'nyc-41471053', '2026-10-26T17:40:00.000Z', 2900, true),
('demo-v07', 'm1', 'nyc-41471053', '2026-11-04T17:05:00.000Z', 3100, true),
('demo-v08', 'm1', 'nyc-41471053', '2026-11-12T17:30:00.000Z', 2700, true),
-- CECCHI'S: 4 visits, last one more than 21 days ago.
('demo-v09', 'm1', 'nyc-50136479', '2026-10-18T00:00:00.000Z', 8800, true),
('demo-v10', 'm1', 'nyc-50136479', '2026-10-25T00:30:00.000Z', 9400, true),
('demo-v11', 'm1', 'nyc-50136479', '2026-11-06T00:15:00.000Z', 8200, true),
('demo-v12', 'm1', 'nyc-50136479', '2026-11-16T23:50:00.000Z', 9100, true),
-- JEJU NOODLE BAR and OSTERIA CARLINA: 1 recent visit each.
('demo-v13', 'm1', 'nyc-50067953', '2026-12-05T18:00:00.000Z', 3400, true),
('demo-v14', 'm1', 'nyc-50109916', '2026-12-09T00:30:00.000Z', 7600, true)
on conflict (id) do nothing;
