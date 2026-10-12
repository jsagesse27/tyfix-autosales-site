-- ============================================================
-- TyFix — Trade-in photos: private bucket
-- Safe to re-run.
--
-- Customers upload through signed upload URLs issued by
-- /api/trade-in/photos, so anonymous visitors need no storage policy at
-- all. Admins read through one-hour signed URLs (src/app/admin/leads).
-- JPEG only and 1 MB per file: the browser converts every photo to JPEG
-- before upload, and the limits bound what a token holder can park here.
--
-- APPLY BEFORE deploying the code that uses it.
-- ============================================================

-- 1. The bucket, private, with its limits
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('trade-in-photos', 'trade-in-photos', false, 1048576, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = 1048576,
      allowed_mime_types = ARRAY['image/jpeg'];

-- 2. Admin-only access (view in the lead popup, remove on lead delete)
DROP POLICY IF EXISTS "Admin can manage trade-in photos" ON storage.objects;
CREATE POLICY "Admin can manage trade-in photos"
  ON storage.objects FOR ALL
  USING (bucket_id = 'trade-in-photos' AND auth.role() = 'authenticated');

-- Verify: should return trade-in-photos | false | 1048576 | {image/jpeg}
SELECT id, public, file_size_limit, allowed_mime_types
  FROM storage.buckets WHERE id = 'trade-in-photos';
