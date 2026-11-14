-- ============================================================
-- TyFix admin Phase 3: Ask, Watchtower and the ledger snapshot. Safe to re-run.
--
-- APPLY BEFORE the Phase 3 deploy: Home, the sweep and Settings read these.
--
-- ledger_snapshot   one row, overwritten on every good sheet read; Home and
--                   Ask fall back to it when the sheet is down. Never grows.
-- watch_events      one row per Watchtower alert ever claimed (the dedupe key).
--                   sent_at null = held for quiet hours. Pruned at 120 days
--                   by 20261113_03; every rule fires only inside a window, so
--                   a pruned key can never match again.
-- briefs            the Monday brief and the monthly read. Pruned at 13 months.
-- business_settings one shared row: Ty's monthly bar and per-car profit floor.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.ledger_snapshot (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  cars jsonb NOT NULL,
  read_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS public.watch_events (
  key text PRIMARY KEY,
  rule text NOT NULL,
  fired_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  payload jsonb
);
CREATE INDEX IF NOT EXISTS idx_watch_events_held ON public.watch_events (fired_at) WHERE sent_at IS NULL;

CREATE TABLE IF NOT EXISTS public.briefs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('weekly', 'monthly')),
  period text NOT NULL,
  facts jsonb NOT NULL,
  text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, period)
);

CREATE TABLE IF NOT EXISTS public.business_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  monthly_bar integer CHECK (monthly_bar IS NULL OR monthly_bar >= 0),
  profit_floor integer CHECK (profit_floor IS NULL OR profit_floor >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.business_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Row security: signed-in admins read all four and edit the settings row.
-- Everything else is written by the server with the service role.
-- Same rule as every admin table: any signed-in user. Safe while sign-ups stay off.
ALTER TABLE public.ledger_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.briefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read ledger snapshot" ON public.ledger_snapshot;
DROP POLICY IF EXISTS "Admins read watch events" ON public.watch_events;
DROP POLICY IF EXISTS "Admins read briefs" ON public.briefs;
DROP POLICY IF EXISTS "Admins read business settings" ON public.business_settings;
DROP POLICY IF EXISTS "Admins update business settings" ON public.business_settings;

CREATE POLICY "Admins read ledger snapshot" ON public.ledger_snapshot FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Admins read watch events" ON public.watch_events FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Admins read briefs" ON public.briefs FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Admins read business settings" ON public.business_settings FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Admins update business settings" ON public.business_settings
  FOR UPDATE USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

-- Verify
SELECT (SELECT count(*) FROM public.business_settings) AS settings_rows,
       (SELECT count(*) FROM public.watch_events) AS watch_events;
