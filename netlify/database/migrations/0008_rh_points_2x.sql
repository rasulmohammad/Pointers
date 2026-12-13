-- RH Guesthouse (nyc-50102230) shows 2x Bilt points in the demo. Team choice (Rasul, Dec 13).
-- Its real Bilt rate in data/partners.csv was 1x.
update partner set bilt_points_rate = 2 where place_id = 'nyc-50102230';
-- The saved points rule that the texts use. The server also refreshes it on the next text.
update offer_rule set offer_value = '2x' where id = 'pts_nyc-50102230';
