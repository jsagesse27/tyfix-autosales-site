// Server-only: one Watchtower pass, run by the 5-minute timer sweep (body {"watch":true}) after its own
// steps. Two stages, so quiet hours and retries need nothing extra:
//   1. claim: every event true now is inserted into watch_events, ON CONFLICT
//      DO NOTHING, with sent_at null. A subject already claimed is skipped.
//   2. send: unsent events from the last 18 hours are claimed by setting
//      sent_at, pushed through pushPlan(), and released (sent_at back to
//      null) when shouldRelease() says so. Rule events wait out 9 pm–8 am;
//      lead events don't.
// Logs counts only, never names.
import { createAdminClient } from '@/lib/supabase/admin';
import { sendToAdmins } from '@/lib/push';
import { pushPlan, shouldRelease, DB_TIMEOUT_MS, type PushPayload } from '@/lib/sweep-rules';
import { getLedger } from '@/lib/ledger';
import { toFacts } from '@/lib/ledger-rules';
import { needsListing } from '@/lib/listing';
import { nyDateKey, addDaysKey } from '@/lib/ny-time';
import { appendToJasonFeed } from '@/lib/jason-feed';
import {
  agingEvents, leadEvents, noShowEvents, noPriceEvents, unlistedEvents, floorEvents,
  isQuietHour, weeklyDue, monthlyDue, weeklyFacts, monthlyFacts, LEAD_RULES,
  type Rule, type WatchEvent, type WatchVehicle, type Settings,
} from './rules';
import { weeklyBrief, monthlyBrief } from './brief';

type Db = ReturnType<typeof createAdminClient>;
type Stored = { key: string; rule: Rule; payload: { push: PushPayload; jason: string } };
export type WatchCounts = { claimed: number; sent: number; held: number; released: number; briefs: number };

const HOUR = 3_600_000;
/** Held events older than this are dropped rather than sent late (9 pm to 8 am is 11 hours). */
const SEND_WITHIN_MS = 18 * HOUR;

const TITLES: Record<Rule, string> = {
  age: 'cars passed an aging mark',
  lead24: 'leads a day old, untouched',
  followup: 'follow-ups a day overdue',
  noshow: 'appointments not marked',
  noprice: 'sales with no figure',
  unlisted: 'cars bought, not listed',
  floor: 'cars below the profit floor',
};

const firstContact = (activity: { kind: string; created_at: string }[] | null) =>
  (activity ?? []).filter((a) => a.kind === 'call' || a.kind === 'text').map((a) => a.created_at).sort()[0] ?? null;

async function load(db: Db, now: Date) {
  const today = nyDateKey(now);
  const since = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const [ledger, vehicles, leads, appts, settings] = await Promise.all([
    getLedger().catch(() => null),
    db.from('vehicles').select('stock_number, year, make, model, listing_status, price, sold_price, sold_date, purchase_date, created_at, photos:vehicle_photos(id)'),
    // Wide enough for every lead window (8 days) and last week's brief (up to 15 days back).
    db
      .from('leads')
      .select('id, name, lead_type, status, created_at, next_follow_up_at, activity:lead_activity(kind, created_at)')
      .or(`created_at.gte.${since(16 * 24 * HOUR)},next_follow_up_at.gte.${since(9 * 24 * HOUR)}`)
      .limit(1000),
    db
      .from('appointments')
      .select('id, name, preferred_date, preferred_time, status')
      .in('status', ['pending', 'confirmed'])
      .gte('preferred_date', addDaysKey(today, -8))
      .lte('preferred_date', today),
    db.from('business_settings').select('monthly_bar, profit_floor').eq('id', 1).maybeSingle(),
  ]);
  // A failed read is an outage, not "nothing to alert": throw so the sweep logs it.
  for (const r of [vehicles, leads, appts, settings]) if (r.error) throw r.error;
  return {
    today,
    cars: ledger ? ledger.cars.map(toFacts) : null,
    /** When the sheet was down: the saved copy's read time. Briefs say so; car alerts wait for the live sheet. */
    staleAt: ledger?.source === 'snapshot' ? ledger.readAt : null,
    vehicles: (vehicles.data ?? []) as WatchVehicle[],
    leads: (leads.data ?? []).map((l) => ({ ...l, touched: (l.activity ?? []).length > 0, first_contact_at: firstContact(l.activity) })),
    appts: appts.data ?? [],
    settings: (settings.data ?? { monthly_bar: null, profit_floor: null }) as Settings,
  };
}

function events(d: Awaited<ReturnType<typeof load>>, now: Date): WatchEvent[] {
  const price = new Map(d.vehicles.filter((v) => v.stock_number).map((v) => [v.stock_number!.toUpperCase(), v.price]));
  // A saved copy would alert on cars sold since it was taken.
  const live = d.staleAt ? null : d.cars;
  const all = [
    ...(live ? agingEvents(live, d.today) : []),
    ...leadEvents(d.leads, now),
    ...noShowEvents(d.appts, now),
    ...noPriceEvents(live, d.vehicles, d.today),
    ...unlistedEvents(d.vehicles, d.today, needsListing),
    ...(live ? floorEvents(live, (s) => price.get(s) ?? null, d.settings.profit_floor, d.today) : []),
  ];
  // One per key: a stock number typed on two sheet rows must not put one key in the insert twice.
  return [...new Map(all.map((e) => [e.key, e])).values()];
}

/** Insert keys not seen before; returns the keys this run won. */
async function claim(db: Db, rows: { key: string; rule: string; payload: unknown; sent_at: string | null }[]): Promise<string[]> {
  if (!rows.length) return [];
  const { data, error } = await db.from('watch_events').upsert(rows, { onConflict: 'key', ignoreDuplicates: true }).select('key');
  if (error) throw error;
  return (data ?? []).map((r: { key: string }) => r.key);
}

async function sendPending(db: Db, now: Date, counts: WatchCounts) {
  const { data: pending, error } = await db
    .from('watch_events')
    .select('key, rule, payload')
    .is('sent_at', null)
    .gt('fired_at', new Date(now.getTime() - SEND_WITHIN_MS).toISOString())
    .order('fired_at', { ascending: true })
    .limit(50);
  if (error) throw error;
  const quiet = isQuietHour(now);
  const due = ((pending ?? []) as Stored[]).filter((e) => e.payload?.push && (!quiet || LEAD_RULES.has(e.rule)));
  counts.held += (pending ?? []).length - due.length;
  if (!due.length) return;

  const { data: won } = await db
    .from('watch_events')
    .update({ sent_at: now.toISOString() })
    .in('key', due.map((e) => e.key))
    .is('sent_at', null)
    .select('key');
  const mine = new Set((won ?? []).map((r: { key: string }) => r.key));
  const byRule = new Map<Rule, Stored[]>();
  for (const e of due.filter((e) => mine.has(e.key))) byRule.set(e.rule, [...(byRule.get(e.rule) ?? []), e]);

  const jason: { kind: string; title: string; text: string }[] = [];
  for (const [rule, list] of byRule) {
    const plan = pushPlan(
      list,
      (e) => e.payload.push,
      (n) => ({ title: `${n} ${TITLES[rule]}`, body: 'Open the admin to see them.', url: list[0].payload.push.url, tag: `watch-${rule}` }),
    );
    for (const { payload, items } of plan) {
      const r = await sendToAdmins(payload);
      counts.sent += r.sent;
      if (shouldRelease(r)) {
        await db.from('watch_events').update({ sent_at: null }).in('key', items.map((i) => i.key));
        counts.released += items.length;
      } else {
        jason.push(...items.map((i) => ({ kind: 'alert', title: i.payload.push.title, text: i.payload.jason })));
      }
    }
  }
  await appendToJasonFeed(jason, now);
}

async function briefs(db: Db, d: Awaited<ReturnType<typeof load>>, now: Date, counts: WatchCounts) {
  if (!d.cars || isQuietHour(now)) return; // no sheet and no saved copy, no brief: the next sweep tries again

  const make = async (kind: 'weekly' | 'monthly', period: string, build: () => Promise<{ facts: unknown; text: string; jason: string; title: string }>) => {
    if (!(await claim(db, [{ key: `brief:${kind}:${period}`, rule: 'brief', payload: null, sent_at: now.toISOString() }])).length) return;
    const b = await build();
    const { error } = await db.from('briefs').upsert({ kind, period, facts: b.facts, text: b.text }, { onConflict: 'kind,period' });
    if (error) {
      // Not saved: release the claim so the next sweep builds it again.
      await db.from('watch_events').delete().eq('key', `brief:${kind}:${period}`);
      throw error;
    }
    counts.briefs++;
    await sendToAdmins({ title: b.title, body: 'Tap to read it.', url: '/admin/brief', tag: `brief-${kind}` });
    await appendToJasonFeed([{ kind: `${kind} brief`, title: b.title, text: b.jason }], now);
  };

  if (weeklyDue(now)) {
    const facts = weeklyFacts(d.cars, d.leads, d.settings, now);
    await make('weekly', facts.week, async () => ({ facts: { ...facts, asOf: d.staleAt }, ...(await weeklyBrief(facts, d.staleAt)), title: 'Your Monday brief is ready' }));
  }
  if (monthlyDue(now)) {
    const facts = monthlyFacts(d.cars, d.settings, now);
    await make('monthly', facts.month, async () => ({ facts: { ...facts, asOf: d.staleAt }, ...monthlyBrief(facts, d.staleAt), title: `${facts.month} in review` }));
  }
}

/**
 * One pass. When watch_events is empty (the first pass after deploy) it seeds
 * instead: everything already true is claimed without sending, so day one
 * doesn't push a flood of old aging cars and stale leads.
 */
export async function runWatchtower(now: Date): Promise<WatchCounts> {
  const db = createAdminClient({ timeoutMs: DB_TIMEOUT_MS });
  const counts: WatchCounts = { claimed: 0, sent: 0, held: 0, released: 0, briefs: 0 };
  const { data: first, error } = await db.from('watch_events').select('key').limit(1);
  if (error) throw error;
  const seed = !first?.length;
  const d = await load(db, now);
  const found = events(d, now);
  counts.claimed = (
    await claim(
      db,
      [
        ...found.map((e) => ({ key: e.key, rule: e.rule, payload: { push: e.push, jason: e.jason }, sent_at: seed ? now.toISOString() : null })),
        // A marker, so a first pass that found nothing still ends seeding.
        ...(seed ? [{ key: `seeded:${now.toISOString()}`, rule: 'seed', payload: null, sent_at: now.toISOString() }] : []),
      ],
    )
  ).length;
  if (seed) {
    console.log(`Watchtower seeded ${counts.claimed - 1} existing conditions without sending.`);
    return counts;
  }
  await sendPending(db, now, counts);
  await briefs(db, d, now, counts);
  return counts;
}

