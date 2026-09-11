-- ============================================================
-- TyFix — Acquisition columns on vehicles
-- Safe to re-run.
--
-- Ty's intake sheet holds 24 columns. Ten of them — every acquisition and
-- money field — had no home in Supabase, which is why a car still had to be
-- typed into the sheet by hand before the admin knew anything about it. These
-- ten give the buy side of a car a home in the database, so the admin can be
-- the place a purchase is recorded and the sheet row is written from it.
--
-- Money columns are integer dollars, matching the existing price, cash_price
-- and msrp columns. There is deliberately NO total_into_car and NO profit
-- column: those are sheet formulas. The app must never assert a number Ty
-- could disagree with, and 44 of his 173 historical profit figures already
-- disagree with the arithmetic.
--
-- Every column is nullable with no default. The 83 legacy cars have no
-- acquisition data in Supabase yet, and a default would invent one.
-- ============================================================

ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS purchase_date       date,
  ADD COLUMN IF NOT EXISTS acquisition_source  text,
  ADD COLUMN IF NOT EXISTS purchase_price      integer,
  ADD COLUMN IF NOT EXISTS title_on_hand       boolean,
  ADD COLUMN IF NOT EXISTS title_status        text,
  ADD COLUMN IF NOT EXISTS whats_needed        text,
  ADD COLUMN IF NOT EXISTS repair_cost_est     integer,
  ADD COLUMN IF NOT EXISTS extra_fees          integer,
  ADD COLUMN IF NOT EXISTS sellers_fee         integer,
  ADD COLUMN IF NOT EXISTS intake_notes        text;

-- Verify: all ten present
SELECT column_name, data_type, is_nullable
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'vehicles'
    AND column_name IN (
      'purchase_date', 'acquisition_source', 'purchase_price', 'title_on_hand',
      'title_status', 'whats_needed', 'repair_cost_est', 'extra_fees',
      'sellers_fee', 'intake_notes'
    )
  ORDER BY column_name;
