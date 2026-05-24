-- ============================================================
-- TyFix — Migration: Appointment System Updates
-- Adds email + instagram fields, unique slot constraint,
-- and public SELECT policy for slot availability checking.
-- ============================================================

-- 1. Add email column (required for confirmation emails)
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS email TEXT DEFAULT '';

-- 2. Add instagram column (optional, for lead follow-up)
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS instagram TEXT DEFAULT '';

-- 3. Unique partial index: one non-cancelled appointment per slot
--    Prevents double-booking even under concurrent requests.
CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_unique_slot
  ON appointments (preferred_date, preferred_time)
  WHERE status != 'cancelled';

-- 4. Allow public SELECT so the /api/appointments/slots endpoint
--    can query booked times without needing auth.
--    The API only returns preferred_time values — never PII.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'appointments'
      AND policyname = 'Public can read appointment times'
  ) THEN
    CREATE POLICY "Public can read appointment times" ON appointments
      FOR SELECT USING (true);
  END IF;
END
$$;
