-- ============================================================
-- Dynamic vehicle labels (2026-11-18). Safe to re-run.
--
-- APPLY BEFORE the deploy: the public inventory read embeds
-- vehicle_price_history and calls best_deal_vehicle_ids().
--
-- vehicles.listed_at       first time the car went Active. Stamped by the
--                          trigger below, so every path that lists a car
--                          (edit page, bulk edit, list dropdown) is covered.
-- vehicle_price_history    one row per price change made after the car was
--                          first listed. Pricing a car before listing it is
--                          not a reduction, so those changes are not kept.
-- best_deal_vehicle_ids()  active cars priced at least 15% under the median
--                          of what TyFix sold cars within 2 model years and
--                          30,000 miles for, with 3+ such sales. Returns ids
--                          only, so no sold price ever reaches the public.
--
-- The other label rules live in src/lib/vehicle-labels.ts (check:labels).
-- ============================================================

ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS listed_at timestamptz;
-- The best guess for cars already listed; only "Just Arrived" reads it.
UPDATE public.vehicles SET listed_at = created_at
  WHERE listing_status = 'active' AND listed_at IS NULL;

CREATE TABLE IF NOT EXISTS public.vehicle_price_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  old_price integer NOT NULL,
  new_price integer NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_vehicle_price_history_vehicle
  ON public.vehicle_price_history (vehicle_id, changed_at);

ALTER TABLE public.vehicle_price_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view price history of active vehicles" ON public.vehicle_price_history;
CREATE POLICY "Public can view price history of active vehicles" ON public.vehicle_price_history
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM public.vehicles v WHERE v.id = vehicle_id AND v.listing_status = 'active'
  ));
DROP POLICY IF EXISTS "Admin full access to price history" ON public.vehicle_price_history;
CREATE POLICY "Admin full access to price history" ON public.vehicle_price_history
  FOR ALL USING (auth.role() = 'authenticated');

CREATE OR REPLACE FUNCTION public.vehicles_track_listing()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.listing_status = 'active' AND NEW.listed_at IS NULL THEN
    NEW.listed_at := now();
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

DROP TRIGGER IF EXISTS vehicles_track_listing ON public.vehicles;
CREATE TRIGGER vehicles_track_listing
  BEFORE INSERT OR UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.vehicles_track_listing();

CREATE OR REPLACE FUNCTION public.best_deal_vehicle_ids()
RETURNS TABLE (vehicle_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT a.id
  FROM public.vehicles a
  JOIN public.vehicles s
    ON s.listing_status = 'sold' AND s.sold_price > 0
   AND abs(substring(s.year FROM '^\d{4}$')::int - substring(a.year FROM '^\d{4}$')::int) <= 2
   AND abs(s.mileage - a.mileage) <= 30000
  WHERE a.listing_status = 'active' AND a.price > 0 AND a.mileage > 0
  GROUP BY a.id, a.price
  HAVING count(*) >= 3
     AND a.price <= 0.85 * percentile_cont(0.5) WITHIN GROUP (ORDER BY s.sold_price)
$$;
REVOKE ALL ON FUNCTION public.best_deal_vehicle_ids() FROM public;
GRANT EXECUTE ON FUNCTION public.best_deal_vehicle_ids() TO anon, authenticated, service_role;
