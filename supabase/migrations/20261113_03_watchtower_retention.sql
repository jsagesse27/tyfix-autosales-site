-- ============================================================
-- TyFix admin Phase 3: keep what grows from piling up. Safe to re-run.
--
-- Daily at 04:15 UTC: watch_events older than 120 days, briefs older than
-- 13 months (a year of history to compare against). ledger_snapshot is one
-- row and never grows. net._http_response needs nothing here: pg_net keeps
-- it 6 hours by itself (see the repo CLAUDE.md, The sweep).
-- Apply after 20261113_02.
-- ============================================================

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'tyfix-watch-prune';

SELECT cron.schedule(
  'tyfix-watch-prune',
  '15 4 * * *',
  $$
  DELETE FROM public.watch_events WHERE fired_at < now() - interval '120 days';
  DELETE FROM public.briefs WHERE created_at < now() - interval '13 months';
  $$
);

-- Verify
SELECT jobname, schedule, active FROM cron.job WHERE jobname IN ('tyfix-alert-sweep', 'tyfix-watch-prune');
