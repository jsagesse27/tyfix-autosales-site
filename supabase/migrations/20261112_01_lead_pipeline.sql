-- ============================================================
-- TyFix admin Phase 2: the lead pipeline. Safe to re-run.
--
-- Six statuses (new, contacted, appointment, showed, sold, lost) plus
-- `closed`, kept only for leads from before this change and shown as
-- "Handled · before new system". No button sets `closed`.
-- One next follow-up per lead and an activity log. The follow-up rules
-- live in src/lib/lead-rules.ts; only the creation default is here.
--
-- APPLY BEFORE the Phase 2 deploy: the admin reads these columns.
-- ============================================================

-- 1. Status: drop whatever status CHECK the live table has, by lookup,
--    so this works whichever earlier migration created it.
DO $$
DECLARE c text;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.leads'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.leads DROP CONSTRAINT %I', c);
  END LOOP;
END $$;

ALTER TABLE public.leads ADD CONSTRAINT leads_status_check
  CHECK (status IN ('new', 'contacted', 'appointment', 'showed', 'sold', 'lost', 'closed'));

-- 2. Lost reason.
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS lost_reason text;

-- 3. Next follow-up. Backfilled only when the column is first created:
--    open `new` leads get +1 hour, every other existing lead none, so old
--    leads are not painted red. Newsletter sign-ups (`subscriber`) are not
--    sales leads and get none; the admin gives them no light either.
--    A re-run changes nothing.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'leads' AND column_name = 'next_follow_up_at'
  ) THEN
    ALTER TABLE public.leads ADD COLUMN next_follow_up_at timestamptz;
    UPDATE public.leads SET next_follow_up_at = now() + interval '1 hour'
    WHERE status = 'new' AND lead_type IS DISTINCT FROM 'subscriber';
  END IF;
END $$;

ALTER TABLE public.leads ALTER COLUMN next_follow_up_at SET DEFAULT (now() + interval '1 hour');

-- 4. Activity log.
CREATE TABLE IF NOT EXISTS public.lead_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('call', 'text', 'note', 'status')),
  body text,
  created_by uuid REFERENCES auth.users(id) DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_activity_lead ON public.lead_activity (lead_id, created_at DESC);

ALTER TABLE public.lead_activity ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin full access to lead activity" ON public.lead_activity;
-- Same rule as every admin table: any signed-in user. Safe while sign-ups stay off.
CREATE POLICY "Admin full access to lead activity" ON public.lead_activity
  FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

-- Verify
SELECT status, count(*) AS leads, count(next_follow_up_at) AS with_follow_up
FROM public.leads GROUP BY status ORDER BY 1;
