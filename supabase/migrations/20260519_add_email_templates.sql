-- ============================================================
-- TyFix Auto Sales — Database Migration
-- Change: Add email templates to site_settings
-- ============================================================

ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS email_template_bos_subject TEXT DEFAULT 'Your Bill of Sale — {Vehicle}',
  ADD COLUMN IF NOT EXISTS email_template_bos_body TEXT DEFAULT 'Thank you for your business!

Hi {BuyerName},

Attached is the link to download your official Bill of Sale for the {Vehicle}.';
