-- ============================================================
-- Drop the columns the dynamic labels replaced (2026-11-18).
--
-- APPLY AFTER the dynamic-labels deploy is live. The site before it still
-- reads these three columns, so dropping them first breaks the live site.
--
-- featured_label      replaced by the computed labels (20261118_01).
-- inspection_status   every car was saved as "pass"; it told buyers nothing.
-- history_report_url  never filled on any of 119 cars.
-- ============================================================

ALTER TABLE public.vehicles
  DROP COLUMN IF EXISTS featured_label,
  DROP COLUMN IF EXISTS inspection_status,
  DROP COLUMN IF EXISTS history_report_url;
