-- ============================================================
-- "In repair" as a listing status, with a paused lot clock (2026-11-18).
-- Safe to re-run.
--
-- APPLY BEFORE the in-repair deploy: the admin offers the status and Home
-- reads the two new columns.
--
-- listing_status 'in_repair'  not on the public site (anon reads 'active' only).
-- repair_since                the day the current repair began, New York date.
--                             Set by the admin (defaults to today); null when
--                             the car is not in repair.
-- repair_days                 finished repair days. Days on the lot =
--                             days since purchase − repair_days − days since
--                             repair_since (ledger-rules.ts daysOnLot()).
--
-- The trigger keeps both honest on every write path (edit page, list
-- dropdown, bulk status, batch add): entering repair stamps a start,
-- leaving it adds the finished days and clears the start.
-- ============================================================

ALTER TABLE public.vehicles DROP CONSTRAINT IF EXISTS vehicles_listing_status_check;
ALTER TABLE public.vehicles ADD CONSTRAINT vehicles_listing_status_check
  CHECK (listing_status IN ('active', 'sold', 'hidden', 'in_repair'));

ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS repair_since date;
ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS repair_days integer NOT NULL DEFAULT 0;

-- Same function as 20261118_01, with the repair clock added.
CREATE OR REPLACE FUNCTION public.vehicles_track_listing()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  IF NEW.listing_status = 'active' AND NEW.listed_at IS NULL THEN
    NEW.listed_at := now();
  END IF;

  -- Repair clock. Leaving repair banks the finished days; a start in the
  -- future is today (a typo, not a plan).
  IF TG_OP = 'UPDATE' AND OLD.listing_status = 'in_repair' AND NEW.listing_status <> 'in_repair' THEN
    NEW.repair_days := OLD.repair_days + greatest(0, today - coalesce(OLD.repair_since, today));
  END IF;
  IF NEW.listing_status = 'in_repair' THEN
    NEW.repair_since := least(coalesce(NEW.repair_since, today), today);
  ELSE
    NEW.repair_since := NULL;
  END IF;

  -- Kept while the car has been public and is not sold, so hiding a car to
  -- re-price it and listing it again still counts as a reduction.
  IF TG_OP = 'UPDATE' AND OLD.listed_at IS NOT NULL AND NEW.listing_status <> 'sold'
     AND OLD.price > 0 AND NEW.price > 0 AND NEW.price IS DISTINCT FROM OLD.price THEN
    INSERT INTO public.vehicle_price_history (vehicle_id, old_price, new_price)
    VALUES (NEW.id, OLD.price, NEW.price);
  END IF;
  RETURN NEW;
END $$;
