import { createClient } from '@supabase/supabase-js';
import { timedFetch } from '../sweep-rules';

/**
 * Server-only Supabase admin client.
 * Uses service_role key to bypass RLS — never expose to client.
 * `timeoutMs` limits every request; only the alert path sets it, since uploads may run long.
 */
export function createAdminClient(opts: { timeoutMs?: number } = {}) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(opts.timeoutMs ? { global: { fetch: timedFetch(opts.timeoutMs) } } : {}),
  });
}
