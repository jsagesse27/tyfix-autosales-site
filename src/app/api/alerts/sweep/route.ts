// The once-a-minute alert sweep, called by Supabase pg_cron (migration
// 20261112_04). Reads the tables rather than hooking the seven places a
// lead is created, so every lead source is caught, the browser one too.
// Each send first claims its row, so a doubled or overlapping run can
// never double-send. Logs and returns counts only, never names or phones.
import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendToAdmins, type PushPayload } from '@/lib/push';
import { nyDateKey, addDaysKey, nyLocalToUtc } from '@/lib/ny-time';

export const dynamic = 'force-dynamic';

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

/** Lock screens are public: a first name, never a full name, phone or message. */
const firstName = (name: string | null) => (name ?? '').trim().split(/\s+/)[0]?.slice(0, 20) || 'Someone';

/** The car, without the asking price trade-ins carry ("Trade-In: 2015 Honda Civic · asks $3,000"). */
function carOf(lead: { vehicle_of_interest: string | null; vehicle: unknown }): string {
  const v = (Array.isArray(lead.vehicle) ? lead.vehicle[0] : lead.vehicle) as { year?: number; make?: string; model?: string } | null;
  const fromVehicle = v ? [v.year, v.make, v.model].filter(Boolean).join(' ') : '';
  const fromText = (lead.vehicle_of_interest ?? '').split(' · ')[0].replace(/^trade-in:\s*/i, '').trim();
  return (fromVehicle || fromText).slice(0, 40);
}

/**
 * Claim a row, send, and release the claim if every device failed so the
 * next minute retries. With no subscriptions at all the claim is kept, so
 * turning alerts on later does not flood old leads.
 */
async function claimAndSend(db: Db, table: 'leads' | 'appointments', column: string, id: string, payload: PushPayload, counts: Counts) {
  const { data } = await db.from(table).update({ [column]: new Date().toISOString() }).eq('id', id).is(column, null).select('id');
  if (!data?.length) return false; // another run claimed it
  const r = await sendToAdmins(payload);
  counts.sent += r.sent;
  if (r.subscriptions > 0 && r.sent === 0) {
    await db.from(table).update({ [column]: null }).eq('id', id);
    counts.released++;
  }
  return true;
}

export async function POST(req: Request) {
  const expected = process.env.ALERT_SWEEP_SECRET;
  if (!expected || !sameSecret(req.headers.get('x-sweep-secret') ?? '', expected)) {
    return new NextResponse(null, { status: 401 });
  }

  const db = createAdminClient();
  const now = new Date();
  const counts: Counts = { newLeads: 0, escalations: 0, reminders: 0, sent: 0, released: 0 };

  try {
    // Newsletter sign-ups are not sales leads: claimed quietly, never pushed.
    await db.from('leads').update({ alerted_at: now.toISOString() }).is('alerted_at', null).eq('lead_type', 'subscriber');

    // 1. New leads.
    const { data: fresh } = await db
      .from('leads')
      .select('id, name, lead_type, vehicle_of_interest, vehicle:vehicles(year, make, model)')
      .is('alerted_at', null)
      .order('created_at', { ascending: true })
      .limit(BATCH);
    for (const l of fresh ?? []) {
      const car = carOf(l);
      const type = TYPE[l.lead_type ?? ''] ?? 'website';
      if (
        await claimAndSend(db, 'leads', 'alerted_at', l.id, {
          title: `New ${type} lead`,
          body: [firstName(l.name), car].filter(Boolean).join(' · '),
          url: `/admin/leads?lead=${l.id}`,
          tag: `lead-${l.id}`,
        }, counts)
      ) counts.newLeads++;
    }

    // 2. Still unopened 15 minutes after the first alert.
    const { data: waiting } = await db
      .from('leads')
      .select('id, name')
      .eq('status', 'new')
      .is('seen_at', null)
      .is('escalated_at', null)
      .lt('alerted_at', new Date(now.getTime() - ESCALATE_AFTER_MS).toISOString())
      .or('lead_type.is.null,lead_type.neq.subscriber')
      .order('alerted_at', { ascending: true })
      .limit(BATCH);
    for (const l of waiting ?? []) {
      if (
        await claimAndSend(db, 'leads', 'escalated_at', l.id, {
          title: '⚠ Lead waiting 15 min',
          body: `${firstName(l.name)} has not been opened yet.`,
          url: `/admin/leads?lead=${l.id}`,
          tag: `lead-${l.id}`,
        }, counts)
      ) counts.escalations++;
    }

    // 3. One hour before each live appointment (New York wall time).
    const today = nyDateKey(now);
    const { data: appts } = await db
      .from('appointments')
      .select('id, name, preferred_date, preferred_time')
      .in('status', ['pending', 'confirmed'])
      .is('reminded_at', null)
      .in('preferred_date', [today, addDaysKey(today, 1)])
      .limit(100);
    for (const a of appts ?? []) {
      let start: Date;
      try {
        start = nyLocalToUtc(a.preferred_date, a.preferred_time);
      } catch {
        continue; // unreadable time: no reminder rather than a wrong one
      }
      const ahead = start.getTime() - now.getTime();
      if (ahead <= 0 || ahead > REMIND_WITHIN_MS) continue;
      if (
        await claimAndSend(db, 'appointments', 'reminded_at', a.id, {
          title: 'Appointment in 1 hour',
          body: `${firstName(a.name)} · ${a.preferred_time}`,
          url: '/admin/appointments',
          tag: `appt-${a.id}`,
        }, counts)
      ) counts.reminders++;
    }
  } catch (e) {
    console.error('Alert sweep failed:', e instanceof Error ? e.message : 'unknown error');
    return NextResponse.json({ ok: false, ...counts }, { status: 500 });
  }

  return NextResponse.json({ ok: true, ...counts });
}
