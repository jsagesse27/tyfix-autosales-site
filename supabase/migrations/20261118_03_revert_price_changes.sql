-- ============================================================
-- Undo a batch of price changes from the Cars list (2026-11-18). Safe to re-run.
--
-- APPLY BEFORE the price-edit deploy: the list's Undo button calls this.
--
-- revert_price_changes(changes)  changes = [{ "id", "before", "after" }, …].
--   Puts each car back to `before`, but only if it is still at `after`, so an
--   undo never wipes someone else's later edit. The vehicles_track_listing
--   trigger (20261118_01) logs the revert too, so both history rows (the change
--   and the revert) are deleted in the same transaction: buyers see neither.
--   A hidden car that was never listed has no history rows; only its price is
--   reverted. Returns the ids it reverted; the caller names the rest.
--
-- SECURITY INVOKER: row security still decides what the caller may touch
-- (the "Admin full access" policies on vehicles and vehicle_price_history).
-- ============================================================

CREATE OR REPLACE FUNCTION public.revert_price_changes(changes jsonb)
RETURNS TABLE (vehicle_id uuid) LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE c jsonb; vid uuid; b integer; a integer;
BEGIN
  IF jsonb_array_length(changes) > 500 THEN RAISE EXCEPTION 'too many changes'; END IF;
  FOR c IN SELECT * FROM jsonb_array_elements(changes) LOOP
    vid := (c->>'id')::uuid; b := (c->>'before')::integer; a := (c->>'after')::integer;
    -- Only a car still at the new price: never undo someone else's later edit.
    UPDATE public.vehicles SET price = b, updated_at = now() WHERE id = vid AND price = a;
    IF FOUND THEN
      -- The change and the revert the trigger just wrote: buyers see neither.
      DELETE FROM public.vehicle_price_history WHERE id IN (
        (SELECT h.id FROM public.vehicle_price_history h WHERE h.vehicle_id = vid AND h.old_price = b AND h.new_price = a ORDER BY h.changed_at DESC LIMIT 1),
        (SELECT h.id FROM public.vehicle_price_history h WHERE h.vehicle_id = vid AND h.old_price = a AND h.new_price = b ORDER BY h.changed_at DESC LIMIT 1));
      vehicle_id := vid; RETURN NEXT;
    END IF;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.revert_price_changes(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.revert_price_changes(jsonb) TO authenticated;
