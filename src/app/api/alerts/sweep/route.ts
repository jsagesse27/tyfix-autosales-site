// The alert sweep, called by the leads insert trigger (migration 20261115_01)
// and by cron-job.org every 5 minutes. Reads the tables rather than hooking the seven places a
// lead is created, so every lead source is caught, the browser one too.
// Each send first claims its row, so a doubled or overlapping run can
// never double-send. Logs and returns counts only, never names or phones.
import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendToAdmins } from '@/lib/push';
import { firstName, carOf, pushPlan, shouldRelease, DB_TIMEOUT_MS, type PushPayload } from '@/lib/sweep-rules';
import { nyDateKey, addDaysKey, nyLocalToUtc } from '@/lib/ny-time';
import { runWatchtower, type WatchCounts } from '@/lib/watch/run';

export const dynamic = 'force-dynamic';
// Watchtower reads the sheet every 5 minutes (cache) and words the Monday brief with a model (20 s cap).
export const maxDuration = 60;

const BATCH = 20;
const ESCALATE_AFTER_MS = 15 * 60_000;
const REMIND_WITHIN_MS = 60 * 60_000;
const TYPE: Record<string, string> = {
  inquiry: 'website',
  chatbot: 'chatbot',
  'trade-in': 'trade-in',
  autoconnect: 'AutoConnect',
};

type Db = ReturnType<typeof createAdminClient>;
type Counts = { newLeads: number; escalations: number; reminders: number; sent: number; released: number };

function sameSecret(given: string, expected: string): boolean {
  // Hash both so the buffers are always the same length.
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Claim every row in one update (WHERE col IS NULL, so an overlapping run
 * can't claim the same row), send by pushPlan(), and release the rows an
 * alert covered when shouldRelease() says so. Returns how many were claimed.
 */
async function claimAndSend<T extends { id: string }>(
  db: Db,
  table: 'leads' | 'appointments',
  column: string,
  rows: T[],
  one: (row: T) => PushPayload,
  many: (n: number) => PushPayload,
  counts: Counts,
): Promise<number> {
  if (!rows.length) return 0;
  const { data } = await db
    .from(table)
    .update({ [column]: new Date().toISOString() })
    .in('id', rows.map((r) => r.id))
    .is(column, null)
    .select('id');
  const won = new Set((data ?? []).map((r: { id: string }) => r.id));
  const claimed = rows.filter((r) => won.has(r.id));
  for (const { payload, items } of pushPlan(claimed, one, many)) {
    const r = await sendToAdmins(payload);
    counts.sent += r.sent;
    if (shouldRelease(r)) {
      await db.from(table).update({ [column]: null }).in('id', items.map((i) => i.id));
      counts.released += items.length;
    }
  }
  return claimed.length;
}

export async function POST(req: Request) {
  const expected = process.env.ALERT_SWEEP_SECRET;
  if (!expected || !sameSecret(req.headers.get('x-sweep-secret') ?? '', expected)) {
    return new NextResponse(null, { status: 401 });
  }

  const db = createAdminClient({ timeoutMs: DB_TIMEOUT_MS });
  const now = new Date();
  const counts: Counts = { newLeads: 0, escalations: 0, reminders: 0, sent: 0, released: 0 };

  try {
    // Newsletter sign-ups are not sales leads: claimed quietly, never pushed.
    await db.from('leads').update({ alerted_at: now.toISOString() }).is('alerted_at', null).eq('lead_type', 'subscriber');

    // 1. New leads.
    const { data: fresh, error: freshErr } = await db
      .from('leads')
      .select('id, name, lead_type, vehicle_of_interest, vehicle:vehicles(year, make, model)')
      .is('alerted_at', null)
      .order('created_at', { ascending: true })
      .limit(BATCH);
    // A failed read is an outage, not "nothing to send": the catch answers 500 (seen in net._http_response for trigger pings and in cron-job.org's history for the timer).
    if (freshErr) throw freshErr;
    counts.newLeads = await claimAndSend(
      db, 'leads', 'alerted_at', fresh ?? [],
      (l) => ({
        title: `New ${TYPE[l.lead_type ?? ''] ?? 'website'} lead`,
        body: [firstName(l.name), carOf(l)].filter(Boolean).join(' · '),
        url: `/admin/leads?lead=${l.id}`,
        tag: `lead-${l.id}`,
      }),
      (n) => ({ title: `${n} new leads`, body: 'Open the inbox to see them.', url: '/admin/leads', tag: 'leads-burst' }),
      counts,
    );

    // 2. Still unopened 15 minutes after the first alert.
    const { data: waiting, error: waitingErr } = await db
      .from('leads')
      .select('id, name')
      .eq('status', 'new')
      .is('seen_at', null)
      .is('escalated_at', null)
      .lt('alerted_at', new Date(now.getTime() - ESCALATE_AFTER_MS).toISOString())
      .or('lead_type.is.null,lead_type.neq.subscriber')
      .order('alerted_at', { ascending: true })
      .limit(BATCH);
    if (waitingErr) throw waitingErr;
    counts.escalations = await claimAndSend(
      db, 'leads', 'escalated_at', waiting ?? [],
      (l) => ({
        title: '⚠ Lead waiting 15 min',
        body: `${firstName(l.name)} has not been opened yet.`,
        url: `/admin/leads?lead=${l.id}`,
        tag: `lead-${l.id}`,
      }),
      (n) => ({ title: `⚠ ${n} leads waiting 15 min`, body: 'Nobody has opened them yet.', url: '/admin/leads', tag: 'leads-waiting' }),
      counts,
    );

    // 3. One hour before each live appointment (New York wall time).
    const today = nyDateKey(now);
    const { data: appts, error: apptsErr } = await db
      .from('appointments')
      .select('id, name, preferred_date, preferred_time')
      .in('status', ['pending', 'confirmed'])
      .is('reminded_at', null)
      .in('preferred_date', [today, addDaysKey(today, 1)])
      .limit(100);
    if (apptsErr) throw apptsErr;
    for (const a of appts ?? []) {
      let start: Date;
      try {
        start = nyLocalToUtc(a.preferred_date, a.preferred_time);
      } catch {
        continue; // unreadable time: no reminder rather than a wrong one
      }
      const ahead = start.getTime() - now.getTime();
      if (ahead <= 0 || ahead > REMIND_WITHIN_MS) continue;
      // One at a time: reminders are time-specific, never bundled.
      const remind = (r: typeof a): PushPayload => ({
        title: 'Appointment in 1 hour',
        body: `${firstName(r.name)} · ${r.preferred_time}`,
        url: '/admin/appointments',
        tag: `appt-${r.id}`,
      });
      counts.reminders += await claimAndSend(db, 'appointments', 'reminded_at', [a], remind, () => remind(a), counts);
    }
  } catch (e) {
    // Supabase errors are plain objects with a message, not Error instances.
    console.error('Alert sweep failed:', (e as { message?: string })?.message ?? 'unknown error');
    return NextResponse.json({ ok: false, ...counts }, { status: 500 });
  }

  // 4. Phase 3 Watchtower: aging cars, stale leads, briefs. Its own try, so it never blocks the lead pushes above.
  // Only on the 5-minute timer (cron-job.org sends {"watch":true}), never on a lead ping: public forms must not drive a full pass.
  if (!(await req.json().then((b) => b?.watch === true, () => false))) return NextResponse.json({ ok: true, ...counts });
  let watch: WatchCounts | { error: true };
  try {
    watch = await runWatchtower(now);
  } catch (e) {
    console.error('Watchtower failed:', (e as { message?: string })?.message ?? 'unknown error');
    watch = { error: true };
  }

  return NextResponse.json({ ok: true, ...counts, watch });
}
