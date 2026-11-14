'use server';

import { revalidateTag, revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth-guard';
import { hashPin } from '@/lib/encryption';

/**
 * Programmatically clears specific Next.js cache tags.
 * Use this after updating the database to ensure public 
 * pages get the fresh data immediately.
 */
export async function clearCacheByKey(tag: string) {
  // Server actions are public endpoints: without this anyone could purge the site's cache in a loop.
  if (!(await requireAdmin())) return;
  revalidateTag(tag, 'max');
}

/**
 * Emergency purge to wipe out all data caches.
 * Clears the full route cache and all specific tags.
 */
export async function clearAllCaches() {
  if (!(await requireAdmin())) return;
  const tags = [
    'vehicles',
    'settings',
    'content',
    'testimonials',
    'sections',
    'blog',
    'leads'
  ];
  
  tags.forEach(tag => {
    revalidateTag(tag, 'max');
  });
  // Home's money: show the sheet as it is now, not after the 5-minute cache.
  revalidateTag('ledger', { expire: 0 });
  
  // Clear full route cache recursively for the entire public site
  revalidatePath('/', 'layout');
}

/**
 * Set the admin lock-screen PIN.
 *
 * Hashing has to happen on the server, so this can't go through the settings
 * page's normal client-side update. Also resets the failure counter, since a
 * deliberate PIN change shouldn't leave the vault locked out.
 */
export async function setAdminPin(pin: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireAdmin();
  if (!user) return { ok: false, error: 'Not authenticated.' };

  if (!/^\d{4}$/.test(pin)) {
    return { ok: false, error: 'PIN must be exactly 4 digits.' };
  }

  const supabase = createAdminClient();
  const { data: settings } = await supabase
    .from('site_settings')
    .select('id')
    .limit(1)
    .single();

  if (!settings) return { ok: false, error: 'Settings row not found.' };

  const { error } = await supabase
    .from('site_settings')
    .update({ admin_pin_hash: hashPin(pin), lock_failures: 0 })
    .eq('id', settings.id);

  if (error) return { ok: false, error: 'Could not save the PIN.' };

  return { ok: true };
}
