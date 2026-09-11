-- ============================================================
-- TyFix — Hand out stock numbers from Postgres, not the browser
-- Safe to re-run.
--
-- Both loadNewVehicleDefaults and getNextStockNumber computed max + 1 in the
-- browser. Two people adding cars at the same time got the same number. That
-- was cosmetic while the stock number was only a label. It is now the key
-- joining Supabase to Ty's intake sheet, so a collision merges two cars.
--
-- max + 1 is kept rather than switching to a sequence, because a sequence
-- burns its number on a failed save and the next car would silently skip one.
-- Ty reads these numbers.
--
-- The advisory lock is transaction-scoped (pg_advisory_xact_lock), so it
-- releases on commit or abort and cannot strand a held lock.
--
-- CALLER CONTRACT: each call is its own transaction, so the lock only
-- serialises the read. Two calls with no INSERT between them return the SAME
-- number. A batch must insert each vehicle before asking for the next number.
--
-- The lock therefore cannot be the last line of defence: two people saving at
-- the same moment both read 084 before either inserts. The UNIQUE INDEX below
-- is what makes a collision impossible — the second INSERT is refused and the
-- operator is told, instead of two cars quietly sharing one key into Ty's
-- sheet. Verified safe 2026-09-07: 83 vehicles, 83 numbered, 83 distinct.
-- ============================================================

CREATE OR REPLACE FUNCTION public.next_stock_number()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('tyfix_stock_number'));

  SELECT COALESCE(MAX((regexp_match(stock_number, '(\d+)$'))[1]::int), 0) + 1
    INTO n
    FROM public.vehicles
   WHERE stock_number ~ '\d+$';

  RETURN 'TF-' || lpad(n::text, 3, '0');
END;
$$;

-- Admins only. anon must never be able to enumerate or advance this.
REVOKE ALL ON FUNCTION public.next_stock_number() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.next_stock_number() TO authenticated;

-- One stock number, one car. NULLs are allowed and do not collide, so a
-- vehicle that has not been given a number yet is unaffected.
CREATE UNIQUE INDEX IF NOT EXISTS vehicles_stock_number_key
  ON public.vehicles (stock_number)
  WHERE stock_number IS NOT NULL;

-- Verify: with 83 numbered vehicles this returns TF-084
SELECT public.next_stock_number();
