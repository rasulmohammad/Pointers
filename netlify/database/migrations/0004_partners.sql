-- 11 partners from data/partners.csv, matched by scripts/match-partners.ts.
-- Rows with confirmed = false show as estimated in the app. Do not edit by hand.

insert into partner (place_id, bilt_points_rate, perk, perk_value_cents, accepts_bilt_cash, confirmed, source_url) values
('nyc-50127380', 1, null, 0, false, true, null),
('nyc-50110272', 1, null, 0, false, true, null),
('nyc-50071506', 4, null, 0, false, true, null),
('nyc-50168310', 1, null, 0, false, true, null),
('nyc-50147042', 4, null, 0, false, true, null),
('nyc-50189089', 1, null, 0, false, true, null),
('nyc-50183062', 1, null, 0, false, true, null),
('nyc-50108655', 4, null, 0, false, true, null),
('nyc-50102230', 1, null, 0, false, true, null),
('nyc-41639470', 2, null, 0, false, true, null),
('nyc-50117118', 4, null, 0, false, true, null)
on conflict (place_id) do nothing;
