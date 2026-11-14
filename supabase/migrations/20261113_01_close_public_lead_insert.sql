-- ============================================================
-- Close the public insert on leads. Safe to re-run.
--
-- APPLY ONLY AFTER the deploy that ships commit "security: lead inserts go
-- through the server routes" is live. Until then the old /autoconnect form
-- and the public routes still insert with the anon key, and they would fail.
--
-- Why (red-team 2026-11-13): "Public can submit leads" allowed any insert
-- with the anon key that ships in the browser, skipping Turnstile and the
-- rate limiter, and letting a caller set status, alerted_at, seen_at and the
-- text that lands on both admins' lock screens. Every public lead now enters
-- through a server route (leads, trade-in, autoconnect, subscribers,
-- appointments, the chat bot) using the service role, which RLS does not
-- apply to, so nothing legitimate needs this policy.
-- ============================================================

DROP POLICY IF EXISTS "Public can submit leads" ON public.leads;

-- Verify: only the admin policy should remain. Any other row whose cmd is
-- INSERT or ALL and whose roles include anon or public is a second door;
-- send it to Claude before dropping it.
SELECT policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'leads'
ORDER BY policyname;
