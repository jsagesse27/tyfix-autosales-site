import { NextResponse } from 'next/server';
import { decryptPayload, verifyPin } from '@/lib/encryption';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { isRateLimited, getClientIp } from '@/lib/rate-limiter';

/** Failed attempts before the vault refuses to unlock at all. */
const MAX_FAILURES = 5;

/** Clear the vault and tell the client to fall back to a full login. */
async function forceRelogin(message: string, status: number) {
  const cookieStore = await cookies();
  cookieStore.delete('_secure_admin_vault');
  return NextResponse.json({ error: message, hard_lock: true }, { status });
}

export async function POST(req: Request) {
  try {
    // A 4-digit PIN is 10,000 guesses. Unthrottled that's minutes of work.
    const ip = await getClientIp();
    if (isRateLimited(ip, 'unvault', 10, 15 * 60 * 1000)) {
      return NextResponse.json(
        { error: 'Too many attempts. Please wait before trying again.' },
        { status: 429 }
      );
    }

    const { pin } = await req.json();

    if (!pin) {
      return NextResponse.json({ error: 'PIN is required' }, { status: 400 });
    }

    const supabaseAdmin = createAdminClient();

    // 1. Fetch site settings to validate the PIN
    const { data: settings, error: fetchErr } = await supabaseAdmin
      .from('site_settings')
      .select('id, admin_pin_hash, lock_failures')
      .limit(1)
      .single();

    if (fetchErr || !settings) {
      return NextResponse.json({ error: 'Settings not found' }, { status: 500 });
    }

    // 2. Check the lock BEFORE comparing. This counter used to increment
    // without ever blocking, so the winning guess always got through.
    if ((settings.lock_failures || 0) >= MAX_FAILURES) {
      return forceRelogin('Too many failed attempts. Please log in again.', 403);
    }

    // 3. No PIN configured means the vault gates nothing. Fail closed to a
    // normal login rather than falling back to a default value.
    if (!settings.admin_pin_hash) {
      return forceRelogin(
        'No lock PIN is configured. Please log in again, then set one in Settings.',
        403
      );
    }

    if (!verifyPin(String(pin), settings.admin_pin_hash)) {
      const newFailures = (settings.lock_failures || 0) + 1;
      await supabaseAdmin
        .from('site_settings')
        .update({ lock_failures: newFailures })
        .eq('id', settings.id);

      if (newFailures >= MAX_FAILURES) {
        return forceRelogin('Too many failed attempts.', 403);
      }

      return NextResponse.json({ error: 'Incorrect PIN' }, { status: 401 });
    }

    // 4. PIN is valid. Reset failures.
    if ((settings.lock_failures || 0) > 0) {
      await supabaseAdmin
        .from('site_settings')
        .update({ lock_failures: 0 })
        .eq('id', settings.id);
    }

    // 5. Unvault the token
    const cookieStore = await cookies();
    const vaultCookie = cookieStore.get('_secure_admin_vault');

    if (!vaultCookie?.value) {
      return forceRelogin('No vaulted session found. You may need to log in again.', 404);
    }

    try {
      const decryptedStr = decryptPayload(vaultCookie.value);
      const sessionData = JSON.parse(decryptedStr);

      // Cleanup the vault cookie
      cookieStore.delete('_secure_admin_vault');

      return NextResponse.json({ success: true, sessionData });
    } catch {
      // Corrupt payload, or encrypted under a key that has since rotated.
      return forceRelogin('Vault expired. Please log in again.', 400);
    }
  } catch (err: any) {
    console.error('[Unvault Error]:', err);
    return NextResponse.json({ error: 'Failed to unvault session' }, { status: 500 });
  }
}
