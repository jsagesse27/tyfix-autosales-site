-- ============================================================
-- TyFix admin Phase 2: push alerts. Safe to re-run.
--
-- push_subscriptions: one row per phone or browser an admin turned
-- alerts on for. The sweep (/api/alerts/sweep) sends with the service
-- role; each admin manages only their own rows from the app.
--
-- Claim columns: the sweep sets each one with
--   UPDATE ... SET <col> = now() WHERE id = $1 AND <col> IS NULL
-- before sending, so overlapping runs can never double-send.
--   leads.alerted_at    new-lead push sent (or deliberately skipped)
--   leads.seen_at       profile opened, or status left `new`
--   leads.escalated_at  15-minute "still waiting" push sent
--   appointments.reminded_at  one-hour reminder sent
--
-- Backfills run only when a column is first created, so nothing from
-- before this migration fires, and a re-run changes nothing.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Admins manage own push subscriptions" ON public.push_subscriptions
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'leads' AND column_name = 'alerted_at') THEN
    ALTER TABLE public.leads ADD COLUMN alerted_at timestamptz;
    ALTER TABLE public.leads ADD COLUMN seen_at timestamptz;
    ALTER TABLE public.leads ADD COLUMN escalated_at timestamptz;
    UPDATE public.leads SET alerted_at = created_at, seen_at = created_at, escalated_at = created_at;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'appointments' AND column_name = 'reminded_at') THEN
    ALTER TABLE public.appointments ADD COLUMN reminded_at timestamptz;
    UPDATE public.appointments SET reminded_at = now();
  END IF;
END $$;

-- The sweep looks for unclaimed rows every minute.
CREATE INDEX IF NOT EXISTS idx_leads_unalerted ON public.leads (created_at) WHERE alerted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_leads_unescalated ON public.leads (alerted_at) WHERE escalated_at IS NULL AND seen_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_appointments_unreminded ON public.appointments (preferred_date) WHERE reminded_at IS NULL;

-- Verify: every existing lead and appointment is already claimed.
SELECT
  (SELECT count(*) FROM public.leads WHERE alerted_at IS NULL) AS leads_unalerted,
  (SELECT count(*) FROM public.appointments WHERE reminded_at IS NULL) AS appointments_unreminded;
