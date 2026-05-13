-- ============================================================
-- TyFix Auto Sales — Database Migration
-- Change #1: Add buyer_id_photo_url to bill_of_sales table
-- ============================================================
-- Run this ONCE in the Supabase SQL Editor before deploying

ALTER TABLE bill_of_sales
  ADD COLUMN IF NOT EXISTS buyer_id_photo_url TEXT;

-- Verify
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'bill_of_sales'
  AND column_name = 'buyer_id_photo_url';
