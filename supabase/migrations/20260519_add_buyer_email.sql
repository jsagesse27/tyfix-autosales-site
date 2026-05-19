-- ============================================================
-- TyFix Auto Sales — Database Migration
-- Change: Add buyer_email to bill_of_sales table
-- ============================================================
-- Run this ONCE in the Supabase SQL Editor before deploying

ALTER TABLE bill_of_sales
  ADD COLUMN IF NOT EXISTS buyer_email TEXT;

-- Verify
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'bill_of_sales'
  AND column_name = 'buyer_email';
