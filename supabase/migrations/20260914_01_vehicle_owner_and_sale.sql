-- ============================================================
-- TyFix — Owner and sale columns on vehicles
-- Safe to re-run.
--
-- OWNER. Ty now lets Suave buy his own cars through the dealership. Without
-- an owner on the row, Suave's first purchase would count in Ty's numbers
-- and Suave's own would be uncomputable. The default is 'tyfix' because it
-- is TRUE for every existing row: all 83 legacy cars are Ty's, so no
-- backfill. Text with a CHECK rather than a boolean, so a third buyer is a
-- value and not a schema change. The sheet shows the label ('Ty'/'Suave'),
-- the database stores the value.
--
-- SALE. Until now the database knew a car was sold (listing_status) and
-- nothing else: price, date and buyer lived only in the sheet's Sold
-- columns, typed by Ty. These three give the sale a home, so the admin and
-- the bill-of-sale flow can record it and the sheet row is written from it.
-- Nullable with no default: a default would invent a sale. There is still
-- NO profit column — profit and days in inventory stay sheet formulas, and
-- the app must never assert a number Ty could disagree with.
-- ============================================================

ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS owner      text NOT NULL DEFAULT 'tyfix',
  ADD COLUMN IF NOT EXISTS sold_price integer,
  ADD COLUMN IF NOT EXISTS sold_date  date,
  ADD COLUMN IF NOT EXISTS sold_to    text;

ALTER TABLE public.vehicles DROP CONSTRAINT IF EXISTS vehicles_owner_check;
ALTER TABLE public.vehicles
  ADD CONSTRAINT vehicles_owner_check CHECK (owner IN ('tyfix', 'suave'));

-- Verify: all four present
SELECT column_name, data_type, is_nullable, column_default
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'vehicles'
    AND column_name IN ('owner', 'sold_price', 'sold_date', 'sold_to')
  ORDER BY column_name;
