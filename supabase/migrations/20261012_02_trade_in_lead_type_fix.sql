-- ============================================================
-- TyFix — Trade-in leads: one spelling
-- Safe to re-run.
--
-- /api/trade-in saved lead_type = 'trade_in', while the admin and the Lead
-- type read 'trade-in', so trade-ins lost their badge colour.
--
-- APPLY AFTER the route fix deploys, or a submission made in between comes
-- in with the old spelling.
--
-- No consent backfill: the route has rejected unconsented trade-ins since
-- the production deploy of 6ef2d3c but never saved the flag, and that
-- deploy time is unknown. Marking rows from before it as consented would be
-- false.
-- ============================================================

UPDATE public.leads SET lead_type = 'trade-in' WHERE lead_type = 'trade_in';

-- Verify: no 'trade_in' row should remain
SELECT lead_type, count(*) FROM public.leads GROUP BY lead_type ORDER BY 1;
