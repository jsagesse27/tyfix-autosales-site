-- ============================================================
-- TyFix admin Phase 2: call the alert sweep every minute. Safe to re-run.
--
-- APPLY LAST, after the Phase 2 deploy is live and after the two Vault
-- secrets exist. Suave creates them himself in the SQL editor; this file
-- holds no secret values:
--   select vault.create_secret('https://<production domain>/api/alerts/sweep', 'alert_sweep_url');
--   select vault.create_secret('<value of ALERT_SWEEP_SECRET in Vercel>', 'alert_sweep_secret');
-- The secret is generated with `openssl rand -hex 32` and can only trigger
-- a sweep, which is harmless to repeat. Never the service role key:
-- pg_net keeps the decrypted header in net.http_request_queue until it
-- sends (Supabase docs, schedule-functions).
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Re-run safe: drop the job by name before scheduling it again.
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'tyfix-alert-sweep';

SELECT cron.schedule(
  'tyfix-alert-sweep',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'alert_sweep_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sweep-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'alert_sweep_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- pg_cron never prunes its run history (Supabase docs, cron quickstart): at one run a
-- minute that is ~525,000 rows a year, and a huge table can break a Postgres upgrade.
-- Keep 7 days. Applied by Suave 2026-11-13.
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'job-run-details-cleanup';

SELECT cron.schedule(
  'job-run-details-cleanup',
  '0 0 * * *',
  $$ DELETE FROM cron.job_run_details WHERE end_time < now() - interval '7 days' $$
);

-- Verify
SELECT jobname, schedule, active FROM cron.job WHERE jobname IN ('tyfix-alert-sweep', 'job-run-details-cleanup');
