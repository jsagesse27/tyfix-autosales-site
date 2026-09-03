# Security Runbook — Phase 1 (red-team findings #1–#10)

Branch: `security/red-team-2026-07`
Date: 2026-07-27

Closes the five Critical and four High findings from the 2026-07-27 red-team scan.
Read this before deploying. **Order matters.**

---

## The one thing that will break the site if you get it wrong

**Deploy the code first. Apply the SQL second.**

The code works whether or not the old database policies are still in place. The SQL
does not work until the code is live. Apply the SQL first and the public site loses
its phone number, hours, and booking slots until the deploy catches up.

---

## Before you deploy

### 1. Add the token secret to Vercel

Generate a value and add it as `APPOINTMENT_TOKEN_SECRET` in the Vercel project's
environment variables (Production and Preview):

```bash
openssl rand -hex 32
```

Without it, appointment confirmation emails throw when generating the cancel link.

Appointment cancel and reschedule links already in customers' inboxes will stop
working. That's expected: bookings cap at 7 days out, so every outstanding link is
worthless within a week anyway.

### 2. Confirm public signup is disabled (finding #8)

Every admin database policy trusts the `authenticated` role rather than an admin
allowlist. If anyone can sign up, anyone can become `authenticated`.

Supabase dashboard → Authentication → Providers → Email → **"Enable Sign Ups" must
be OFF**.

This is the only finding that can't be fixed from the codebase. If sign-ups are on,
turning them off closes it completely. If they're already off, nothing to do.

---

## Deploy sequence

| Step | Action | Verify before continuing |
|---|---|---|
| 1 | Merge `security/red-team-2026-07` and let Vercel deploy | Deployment green, public site loads normally |
| 2 | Supabase SQL editor: run `20260727_01_private_bill_of_sales_bucket.sql` | Final SELECT returns `public = false` |
| 3 | Run `20260727_02_revoke_public_read_policies.sql` | Final SELECT shows no policy with `qual = true` |
| 4 | Run `20260727_03_admin_pin_hash.sql` | Final SELECT returns `admin_pin_hash` only |
| 5 | Run `20260727_04_verify_security_fixes.sql` | See expectations inside the file. Checks 2 and 3 must return **zero rows** |
| 6 | Admin → Settings → set a new 4-digit lock PIN | "PIN updated." appears |

Between steps 1 and 3 the site is fully working, just still exposed. Don't stop there.

---

## Smoke checklist

Walk this after step 5. No test suite exists, so this is the verification.

**Public site**

- [ ] Homepage loads: phone number, hours, and branding all present (proves the
      `site_settings` move worked)
- [ ] Inventory list and a vehicle detail page render
- [ ] Booking widget shows available time slots, and already-booked ones are
      greyed out (proves the `/slots` move worked)
- [ ] Submit a real appointment. Confirmation email arrives.
- [ ] Click the cancel link in that email. It cancels.
- [ ] Book another, click the reschedule link, move it. Updated email arrives.
- [ ] AI chatbot answers and can look up inventory

**Admin**

- [ ] Log in
- [ ] File cabinet loads, and Download opens the PDF (signed URL)
- [ ] ID photo icon opens the photo for a bill that has one
- [ ] Re-send button sends to the buyer's address
- [ ] Generate a new bill of sale end to end, including download and email
- [ ] Lock the dashboard, unlock with the new PIN
- [ ] Enter a wrong PIN five times: it stops accepting and asks for a full login
- [ ] VIN scanner still works while logged in

**Should now fail (this is the point)**

- [ ] Logged out, `POST /api/send-bill-of-sale` returns 401
- [ ] Logged out, `POST /api/vin-scan` returns 401
- [ ] Anon key against `site_settings` or `appointments` returns no rows
- [ ] A `bill-of-sales` storage URL without a signature returns 400/403

---

## Known side effects

**Bill-of-sale links already emailed to past buyers are dead.** The bucket is
private now, so old public URLs no longer resolve. If a buyer asks, open the file
cabinet and hit the re-send button. New links last 90 days.

**Cancel and reschedule links already emailed are dead.** Token secret changed.
Self-resolving within a week.

**Admin sessions vaulted before this deploy require one re-login.** Any vault the
new code can't read clears itself and falls back to normal login rather than
erroring.

**`pdf_public_url` is now a vestigial column.** Kept because it satisfies a NOT NULL
constraint and the storage path can be recovered from it for old rows. Nothing
reads it as a URL.

---

## Rollback

Each migration is independently reversible.

```sql
-- Undo 01: re-open the bucket (only as an emergency measure — this restores
-- public access to buyer ID photos)
UPDATE storage.buckets SET public = true WHERE id = 'bill-of-sales';
CREATE POLICY "Public can view bill-of-sale files"
  ON storage.objects FOR SELECT USING (bucket_id = 'bill-of-sales');

-- Undo 02: restore anon reads (re-exposes customer PII)
CREATE POLICY "Public can view site settings" ON site_settings FOR SELECT USING (true);
CREATE POLICY "Public can read appointment times" ON appointments FOR SELECT USING (true);
```

Migration 03 drops a column, so rolling it back loses the plaintext PIN. That's
intended. Set a new PIN in Settings instead of restoring the old one.

Reverting the code is a normal Vercel rollback. If you revert the code, revert the
SQL too, in reverse order.

---

## Still open after this pass

Findings #11–#16 are Medium and Low, deliberately deferred. They're scoped in the
AIOS workspace at `plans/2026-07-27-tyfix-autosales-security-hardening-phase-2.md`:

- #11 Turnstile fails open when unconfigured or when Cloudflare is unreachable
- #12 vault encryption key is derived from the Supabase service role key
- #13 chatbot tools write to the database without input validation
- #14 CSP allows `unsafe-eval`; cancel page interpolates a name without escaping
- #15 Supabase error objects logged wholesale, so PII reaches Vercel logs
- #16 no HSTS header
- #9 rate limit counters are per-lambda and reset on cold start

Phase 2 also fixes a bug found while planning it: the CSP omits every analytics
host, so Google Tag Manager, GA4, and the Meta Pixel are blocked in production
whenever their env vars are set.
