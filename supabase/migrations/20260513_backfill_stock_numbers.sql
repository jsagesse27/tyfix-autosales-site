-- ============================================================
-- TyFix Auto Sales — Database Migration
-- Change #9: Stock Number Backfill
-- ============================================================
-- STEP 1: Run this FIRST to backfill all existing vehicles
-- with sequential TF-001, TF-002, etc. (oldest vehicle = #001)
-- ============================================================

DO $$
DECLARE
  v RECORD;
  counter INT := 1;
BEGIN
  FOR v IN
    SELECT id FROM vehicles ORDER BY created_at ASC
  LOOP
    UPDATE vehicles
    SET stock_number = 'TF-' || LPAD(counter::TEXT, 3, '0')
    WHERE id = v.id;
    counter := counter + 1;
  END LOOP;
END $$;

-- Verify results
SELECT id, year, make, model, stock_number, created_at
FROM vehicles
ORDER BY created_at ASC
LIMIT 20;
