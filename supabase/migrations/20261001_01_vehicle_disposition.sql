-- ============================================================
-- TyFix — Disposition on vehicles
-- Safe to re-run.
--
-- Some cars leave the business without a sale. Ty kept the F-150 (TF-027)
-- as a work truck and the Lexus RX400h (TF-083) as his auction car. Marked
-- 'sold' with no price, they read as two $0 sales; marked active, they read
-- as stock that ages forever. Neither is true. DISPOSITION names the third
-- outcome so money figures can leave them out of sales AND out of stock and
-- show them on their own line.
--
-- Null means the car is stock or sold the normal way. Text with a CHECK so a
-- new outcome is a value, not a schema change. The sheet records the same
-- thing in Sold To ("KEPT: ...", "JUNKED"); the sheet stays the source.
-- ============================================================

ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS disposition text;

ALTER TABLE public.vehicles DROP CONSTRAINT IF EXISTS vehicles_disposition_check;
ALTER TABLE public.vehicles
  ADD CONSTRAINT vehicles_disposition_check
  CHECK (disposition IS NULL OR disposition IN ('kept', 'junked'));

-- The two keeps: off the public site, no sale recorded.
UPDATE public.vehicles
   SET disposition = 'kept', listing_status = 'hidden'
 WHERE stock_number IN ('TF-027', 'TF-083')
   AND sold_price IS NULL AND sold_date IS NULL;

-- Verify
SELECT stock_number, make, model, listing_status, disposition, sold_price, sold_date
  FROM public.vehicles
 WHERE disposition IS NOT NULL
 ORDER BY stock_number;
