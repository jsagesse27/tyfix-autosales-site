-- ============================================================
-- TyFix — Security fix 3/4: hash the admin lock-screen PIN
-- Safe to re-run.
--
-- The PIN was stored in plain text on site_settings, which was publicly
-- readable (see migration 02). It's now stored as a scrypt hash written by
-- the setAdminPin server action.
--
-- The hash column starts EMPTY on purpose. Until a PIN is set in
-- Settings, a locked admin session clears the vault cookie and asks for a
-- normal login instead. That fails closed without ever locking anyone out.
-- ============================================================

-- 1. New hashed column (format: salt:hash, both hex)
ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS admin_pin_hash TEXT;

-- 2. Drop the plaintext column. Nothing reads it after this deploy.
ALTER TABLE site_settings
  DROP COLUMN IF EXISTS admin_pin;

-- 3. Clear any stale lockout so the first unlock attempt isn't blocked
UPDATE site_settings SET lock_failures = 0 WHERE lock_failures IS DISTINCT FROM 0;

-- Verify: admin_pin_hash present, admin_pin gone
SELECT column_name
  FROM information_schema.columns
  WHERE table_name = 'site_settings'
    AND column_name IN ('admin_pin', 'admin_pin_hash');
