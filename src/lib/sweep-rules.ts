// What the alert sweep decides, kept pure so `npm run check:sweep` can test
// it under bare node: the lock-screen text, when several alerts become one,
// and when a claim is released for the next run to retry. Phase 3's
// Watchtower sends through the same pushPlan() and shouldRelease().

export type PushPayload = { title: string; body: string; url: string; tag: string };
export type SendResult = { subscriptions: number; sent: number; failed: number; error?: true };

/** Lock screens are public: a first name, never a full name, phone or message. */
export const firstName = (name: string | null) => (name ?? '').trim().split(/\s+/)[0]?.slice(0, 20) || 'Someone';

/** The car, without the asking price trade-ins carry ("Trade-In: 2015 Honda Civic · asks $3,000"). */
export function carOf(lead: { vehicle_of_interest: string | null; vehicle: unknown }): string {
  const v = (Array.isArray(lead.vehicle) ? lead.vehicle[0] : lead.vehicle) as { year?: number; make?: string; model?: string } | null;
  const fromVehicle = v ? [v.year, v.make, v.model].filter(Boolean).join(' ') : '';
  const fromText = (lead.vehicle_of_interest ?? '').split(' · ')[0].replace(/^trade-in:\s*/i, '').trim();
  return (fromVehicle || fromText).slice(0, 40);
}

/** Up to this many alerts of one kind in one sweep go out one by one; more become one summary (Suave, 2026-11-12). */
export const BURST = 3;

/** One alert per item, or one summary covering all of them past BURST. Each entry names the items it covers. */
export function pushPlan<T>(
  items: T[],
  one: (item: T) => PushPayload,
  many: (n: number) => PushPayload,
): { payload: PushPayload; items: T[] }[] {
  if (items.length > BURST) return [{ payload: many(items.length), items }];
  return items.map((item) => ({ payload: one(item), items: [item] }));
}

/**
 * Release the claim so the next run retries when the subscription read
 * failed, or phones exist and none got it. With no phones at all the claim is
 * kept, so turning alerts on later does not flood old leads.
 */
export const shouldRelease = (r: SendResult) => Boolean(r.error) || (r.subscriptions > 0 && r.sent === 0);

/** A stalled connection throws no error, it just waits; these turn a stall into one (2026-11-17 timeout). */
export const DB_TIMEOUT_MS = 5_000;
export const PUSH_TIMEOUT_MS = 8_000;

/** fetch with a time limit, keeping any abort signal the caller passed. */
export const timedFetch =
  (ms: number, base: typeof fetch = fetch): typeof fetch =>
  (input, init) =>
    base(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms) });
