-- Real Bilt partners earn up to 4x. 0001_init.sql allowed only 1 to 3.
-- Widen the check to 1 to 10, so promo rates need no new migration.
alter table partner drop constraint if exists partner_bilt_points_rate_check;
alter table partner add constraint partner_bilt_points_rate_check check (bilt_points_rate between 1 and 10);
