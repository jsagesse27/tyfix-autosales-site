import { createClient } from '@/lib/supabase/server';
import type { User } from '@supabase/supabase-js';

/**
 * Server-side admin check for API routes.
 *
 * `proxy.ts` guards page navigations to /admin/*, but API routes are hit
 * directly and get no middleware protection. Any route that reads customer
 * data, sends mail, or spends API credits must call this first.
 *
 * Returns the authenticated user, or null if the request isn't authenticated.
 */
export async function requireAdmin(): Promise<User | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ?? null;
}
