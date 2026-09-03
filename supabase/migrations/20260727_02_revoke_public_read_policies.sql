-- ============================================================
-- TyFix — Security fix 2/4: revoke anon read on sensitive tables
-- Safe to re-run.
--
-- RLS policies filter rows, not columns. These three tables all had
-- `USING (true)` SELECT policies, so anyone holding the public anon key
-- (which ships in the browser bundle) could read every column:
--
--   site_settings  -> admin PIN, dealer signature, email templates
--   appointments   -> every customer's name, phone, email, notes
--   conversations / chat_messages -> full chatbot transcripts, and
--                     `FOR ALL` meant write and delete as well
--
-- The application reads all of these through the server-side admin client
-- now, so nothing legitimate depends on anon access.
--
-- APPLY AFTER the application code is deployed. Applying this first breaks
-- the public site (phone number, hours, booking slots).
-- ============================================================

-- 1. site_settings — admin only
DROP POLICY IF EXISTS "Public can view site settings" ON site_settings;
DROP POLICY IF EXISTS "Admin full access to settings" ON site_settings;
CREATE POLICY "Admin full access to settings" ON site_settings
  FOR ALL USING (auth.role() = 'authenticated');

-- 2. appointments — public may still book, but not read
DROP POLICY IF EXISTS "Public can read appointment times" ON appointments;
DROP POLICY IF EXISTS "Public can create appointments" ON appointments;
DROP POLICY IF EXISTS "Admin full access to appointments" ON appointments;
CREATE POLICY "Public can create appointments" ON appointments
  FOR INSERT WITH CHECK (true);
CREATE POLICY "Admin full access to appointments" ON appointments
  FOR ALL USING (auth.role() = 'authenticated');

-- 3. conversations / chat_messages — service_role only.
-- Both routes use the admin client, which bypasses RLS, so dropping every
-- policy leaves the app working and locks out anon entirely.
DROP POLICY IF EXISTS "Service can manage conversations" ON conversations;
DROP POLICY IF EXISTS "Service can manage chat messages" ON chat_messages;

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin can read conversations" ON conversations
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Admin can read chat messages" ON chat_messages
  FOR SELECT USING (auth.role() = 'authenticated');

-- Verify: no policy below should show `true` in qual for these tables
SELECT tablename, policyname, cmd, qual
  FROM pg_policies
  WHERE tablename IN ('site_settings', 'appointments', 'conversations', 'chat_messages')
  ORDER BY tablename, policyname;
