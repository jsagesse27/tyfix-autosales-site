-- ============================================================
-- TyFix — Security fix 4/4: verification (read-only)
-- Changes nothing. Run after 01-03 to confirm they landed.
-- ============================================================

-- 1. bill-of-sales bucket must be private
--    EXPECT: public = false
SELECT 'bucket' AS check, id, public::text AS value
  FROM storage.buckets WHERE id = 'bill-of-sales';

-- 2. No anon-readable policy may remain on the sensitive tables.
--    EXPECT: zero rows.
SELECT 'open_policy' AS check, tablename, policyname, cmd, qual
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename IN ('site_settings', 'appointments', 'conversations', 'chat_messages')
    AND cmd IN ('SELECT', 'ALL')
    AND qual = 'true';

-- 3. No storage policy may grant unauthenticated read of bills of sale.
--    EXPECT: zero rows.
SELECT 'open_storage_policy' AS check, policyname, cmd, qual
  FROM pg_policies
  WHERE schemaname = 'storage'
    AND tablename = 'objects'
    AND qual LIKE '%bill-of-sales%'
    AND qual NOT LIKE '%authenticated%';

-- 4. PIN column swap
--    EXPECT: admin_pin_hash only.
SELECT 'pin_columns' AS check, column_name
  FROM information_schema.columns
  WHERE table_name = 'site_settings'
    AND column_name IN ('admin_pin', 'admin_pin_hash');

-- 5. RLS must be enabled on every table holding customer data.
--    EXPECT: rowsecurity = true for all.
SELECT 'rls_enabled' AS check, tablename, rowsecurity::text AS value
  FROM pg_tables
  WHERE schemaname = 'public'
    AND tablename IN ('site_settings', 'appointments', 'leads', 'bill_of_sales', 'conversations', 'chat_messages')
  ORDER BY tablename;
