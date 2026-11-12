-- ============================================================
-- TyFix admin Phase 2: per-admin Home preferences. Safe to re-run.
--
-- One row per signed-in admin: which Home widgets are on, in order, and
-- the owner filter. Per admin on purpose, so not `site_settings`, which is
-- one shared row (and holds the PIN hash). Each admin reads and writes
-- only their own row.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.admin_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  layout jsonb NOT NULL DEFAULT '[]'::jsonb,
  owner_filter text NOT NULL DEFAULT 'Ty' CHECK (owner_filter IN ('Ty', 'Suave', 'all')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read own preferences" ON public.admin_preferences;
DROP POLICY IF EXISTS "Admins insert own preferences" ON public.admin_preferences;
DROP POLICY IF EXISTS "Admins update own preferences" ON public.admin_preferences;
CREATE POLICY "Admins read own preferences" ON public.admin_preferences
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Admins insert own preferences" ON public.admin_preferences
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "Admins update own preferences" ON public.admin_preferences
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
