'use server';

import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth-guard';
import { isPushEndpoint, pushReady, sendToAdmins } from '@/lib/push';

type Sub = { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };

const key = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length <= 512 && /^[A-Za-z0-9_=-]+$/.test(v);

/** Save this device's push subscription for the signed-in admin. */
export async function subscribePush(sub: Sub, userAgent?: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireAdmin();
  if (!user) return { ok: false, error: 'Signed out. Sign in again.' };
  if (!isPushEndpoint(sub?.endpoint) || !key(sub.keys?.p256dh) || !key(sub.keys?.auth)) {
    return { ok: false, error: 'This browser gave a subscription the server does not accept.' };
  }
  const supabase = await createClient();
  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: user.id,
      endpoint: sub.endpoint,
      p256dh: sub.keys!.p256dh as string,
      auth: sub.keys!.auth as string,
      user_agent: typeof userAgent === 'string' ? userAgent.slice(0, 300) : null,
    },
    { onConflict: 'endpoint' },
  );
  // RLS refuses a row another admin owns: this device is already on their alerts.
  return error ? { ok: false, error: 'Not saved. If the other admin uses this browser, turn alerts off there first.' } : { ok: true };
}

export async function unsubscribePush(endpoint: string): Promise<{ ok: boolean }> {
  const user = await requireAdmin();
  if (!user || typeof endpoint !== 'string') return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
  return { ok: !error };
}

/** A test alert to every device this admin turned alerts on for. */
export async function sendTestPush(): Promise<{ ok: boolean; sent: number; subscriptions: number; error?: string }> {
  const user = await requireAdmin();
  if (!user) return { ok: false, sent: 0, subscriptions: 0, error: 'Signed out. Sign in again.' };
  try {
    if (!pushReady()) return { ok: false, sent: 0, subscriptions: 0, error: 'Alerts are not set up on the server yet (VAPID keys missing).' };
  } catch {
    return { ok: false, sent: 0, subscriptions: 0, error: 'The alert keys in Vercel are not valid. VAPID_SUBJECT must start with mailto:.' };
  }
  const r = await sendToAdmins(
    { title: 'TyFix test alert', body: 'Alerts work on this device.', url: '/admin/settings', tag: 'test' },
    { userId: user.id },
  );
  if (r.error) return { ok: false, sent: 0, subscriptions: 0, error: 'Could not read this device\'s alert settings. Try again.' };
  return { ok: r.sent > 0, sent: r.sent, subscriptions: r.subscriptions };
}
