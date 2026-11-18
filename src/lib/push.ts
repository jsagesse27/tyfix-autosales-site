// Server-only: web push to the admins' phones. Payloads carry a first name
// and a car at most, because lock screens are public (Phase 2 decision 7).
import webpush from 'web-push';
import { createAdminClient } from './supabase/admin';
import { DB_TIMEOUT_MS, PUSH_TIMEOUT_MS, type PushPayload, type SendResult } from './sweep-rules';

export type { PushPayload };

let configured = false;

/** VAPID keys come from the environment (set by Suave in Vercel). Without them nothing sends. */
export function pushReady(): boolean {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!pub || !priv || !subject) return false;
  if (!configured) {
    webpush.setVapidDetails(subject, pub, priv);
    configured = true;
  }
  return true;
}

/**
 * Sends to every admin subscription (or one admin's, for a test). A
 * subscription the push service reports gone (404/410) is deleted.
 */
export async function sendToAdmins(
  payload: PushPayload,
  opts: { userId?: string } = {},
): Promise<SendResult> {
  try {
    if (!pushReady()) return { subscriptions: 0, sent: 0, failed: 0 };
  } catch {
    // A malformed VAPID key or subject (e.g. no "mailto:") throws here; report it so the sweep releases its claims.
    return { subscriptions: 0, sent: 0, failed: 0, error: true };
  }
  const supabase = createAdminClient({ timeoutMs: DB_TIMEOUT_MS });
  let q = supabase.from('push_subscriptions').select('id, endpoint, p256dh, auth');
  if (opts.userId) q = q.eq('user_id', opts.userId);
  const { data: subs, error } = await q;
  // A failed read is not "nobody subscribed": the sweep releases its claim and retries.
  if (error) return { subscriptions: 0, sent: 0, failed: 0, error: true };
  if (!subs?.length) return { subscriptions: 0, sent: 0, failed: 0 };

  const body = JSON.stringify(payload);
  const results = await Promise.allSettled(
    subs.map((s) =>
      webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
        TTL: 3600,
        timeout: PUSH_TIMEOUT_MS,
        urgency: 'high',
        topic: payload.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || undefined,
      }),
    ),
  );

  const gone: string[] = [];
  let sent = 0;
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') sent++;
    else if ([404, 410].includes((r.reason as { statusCode?: number })?.statusCode ?? 0)) gone.push(subs[i].id);
  });
  if (gone.length) await supabase.from('push_subscriptions').delete().in('id', gone);
  return { subscriptions: subs.length, sent, failed: subs.length - sent };
}

/** Push services the browsers use. A subscription pointing anywhere else is refused, so the server never posts to an arbitrary URL. */
const PUSH_HOSTS = ['fcm.googleapis.com', 'android.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', 'notify.windows.com'];

export function isPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length > 1024) return false;
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && PUSH_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}
