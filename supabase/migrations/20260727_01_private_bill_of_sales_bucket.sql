-- ============================================================
-- TyFix — Security fix 1/4: make the bill-of-sales bucket private
-- Safe to re-run.
--
-- The bucket was public with an unrestricted SELECT policy, which meant
-- buyer ID photos and signed bills of sale could be listed and downloaded
-- by anyone. Downloads now go through short-lived signed URLs generated
-- server-side (src/lib/bill-of-sale-urls.ts).
--
-- APPLY AFTER the application code is deployed. Before that, the admin file
-- cabinet still expects public URLs.
-- ============================================================

-- 1. Flip the bucket to private
UPDATE storage.buckets
  SET public = false
  WHERE id = 'bill-of-sales';

-- 2. Remove anonymous read access
DROP POLICY IF EXISTS "Public can view bill-of-sale files" ON storage.objects;

-- 3. Admin-only access remains (recreated for idempotency)
DROP POLICY IF EXISTS "Admin can manage bill-of-sale files" ON storage.objects;
CREATE POLICY "Admin can manage bill-of-sale files"
  ON storage.objects FOR ALL
  USING (bucket_id = 'bill-of-sales' AND auth.role() = 'authenticated');

-- Verify: should return public = false
SELECT id, public FROM storage.buckets WHERE id = 'bill-of-sales';
