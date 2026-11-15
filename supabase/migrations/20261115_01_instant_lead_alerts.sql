-- ============================================================
-- Alerts without the minute cron. Safe to re-run.
--
-- 1. A new lead calls the sweep right away (one pg_net call per insert
--    statement), so the phone buzzes in seconds and nothing runs on a
--    quiet day. Every lead source is caught, because it sits on the table.
-- 2. The every-minute pg_cron job is removed. An outside timer
--    (cron-job.org, every 5 minutes, same URL and x-sweep-secret header)
--    covers the 15-minute escalation and the 1-hour appointment reminder.
--
-- Why: on 2026-11-14 the database timed out on every query. pg_stat_statements
-- showed pg_cron's own run-history writes averaging 2 to 5 seconds each,
-- while the sweep's reads never reached the top 15.
--
-- Uses the Vault secrets alert_sweep_url and alert_sweep_secret that
-- 20261112_04 already needs. Apply after setting up the cron-job.org job,
-- so there is no gap with no timer at all.
-- ============================================================

CREATE OR REPLACE FUNCTION public.ping_alert_sweep()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER  -- whoever inserts the lead must not need Vault access
SET search_path = ''
AS $$
BEGIN
  -- Newsletter sign-ups are not sales leads; the sweep claims them quietly.
  IF NOT EXISTS (SELECT 1 FROM new_rows WHERE lead_type IS DISTINCT FROM 'subscriber') THEN
    RETURN NULL;
  END IF;
  BEGIN
    PERFORM net.http_post(
      url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'alert_sweep_url'),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-sweep-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'alert_sweep_secret')
      ),
      body := '{}'::jsonb
    );
  EXCEPTION WHEN OTHERS THEN
    -- Never lose a lead over an alert: the 5-minute timer still finds it.
    RAISE WARNING 'ping_alert_sweep failed: %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.ping_alert_sweep() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS leads_ping_alert_sweep ON public.leads;
CREATE TRIGGER leads_ping_alert_sweep
  AFTER INSERT ON public.leads
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.ping_alert_sweep();

-- The minute job goes. job-run-details-cleanup stays (daily, cheap).
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'tyfix-alert-sweep';

-- Verify: the trigger is listed and tyfix-alert-sweep is gone.
SELECT tgname, tgenabled FROM pg_trigger WHERE tgname = 'leads_ping_alert_sweep';
SELECT jobname, schedule, active FROM cron.job;
