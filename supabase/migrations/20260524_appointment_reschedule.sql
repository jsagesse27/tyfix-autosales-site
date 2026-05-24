-- ============================================================
-- TyFix — Migration: Appointment Rescheduling
-- Adds rescheduled_count and removes the strict unique constraint
-- so the app can manage overlapping 30-min block constraints natively.
-- ============================================================

-- 1. Add rescheduled_count to track 1-time limit
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS rescheduled_count INTEGER DEFAULT 0;

-- 2. Drop the strict exact-match unique index
-- The application API will now handle overlapping double-book prevention
-- (e.g., 9:30 overlaps with 10:00). We can't rely purely on a unique index
-- for overlapping block logic without complex PostgreSQL range types.
DROP INDEX IF EXISTS idx_appointments_unique_slot;
