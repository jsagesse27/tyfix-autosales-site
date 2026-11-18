// src/lib/sweep-rules.selfcheck.mts — `npm run check:sweep`
import assert from 'node:assert/strict';
import { firstName, carOf, pushPlan, shouldRelease, timedFetch, BURST, type PushPayload } from './sweep-rules.ts';

assert.equal(firstName('Marcus Lee Brown'), 'Marcus');
assert.equal(firstName('  '), 'Someone');
assert.equal(firstName(null), 'Someone');

// The asking price never reaches a lock screen.
assert.equal(carOf({ vehicle_of_interest: 'Trade-In: 2015 Honda Civic · asks $3,000', vehicle: null }), '2015 Honda Civic');
assert.equal(carOf({ vehicle_of_interest: 'Trade-In: 2015 Honda Civic', vehicle: { year: 2011, make: 'Toyota', model: 'Camry' } }), '2011 Toyota Camry');
assert.equal(carOf({ vehicle_of_interest: null, vehicle: [{ year: 2009, make: 'Honda', model: 'Accord' }] }), '2009 Honda Accord');
assert.equal(carOf({ vehicle_of_interest: null, vehicle: null }), '');

const one = (n: number): PushPayload => ({ title: `lead ${n}`, body: '', url: '/admin/leads', tag: `lead-${n}` });
const many = (n: number): PushPayload => ({ title: `${n} new leads`, body: '', url: '/admin/leads', tag: 'leads-burst' });

assert.equal(BURST, 3);
const three = pushPlan([1, 2, 3], one, many);
assert.deepEqual(three.map((p) => p.payload.title), ['lead 1', 'lead 2', 'lead 3']);
assert.deepEqual(three.map((p) => p.items), [[1], [2], [3]], 'each alert covers its own lead');
const four = pushPlan([1, 2, 3, 4], one, many);
assert.equal(four.length, 1);
assert.equal(four[0].payload.title, '4 new leads');
assert.deepEqual(four[0].items, [1, 2, 3, 4], 'the summary covers every claimed lead, so a release frees them all');
assert.deepEqual(pushPlan([], one, many), []);

assert.equal(shouldRelease({ subscriptions: 0, sent: 0, failed: 0, error: true }), true, 'read failed: retry');
assert.equal(shouldRelease({ subscriptions: 2, sent: 0, failed: 2 }), true, 'every phone failed: retry');
assert.equal(shouldRelease({ subscriptions: 2, sent: 1, failed: 1 }), false, 'one phone got it');
assert.equal(shouldRelease({ subscriptions: 0, sent: 0, failed: 0 }), false, 'no phones: keep the claim, no flood later');

// AbortSignal.timeout's timer doesn't hold the process open, so bare node would exit before it fires
// (a server always has other work). This one does, and fails the check if the limit never fires.
const deadline = setTimeout(() => { console.error('timedFetch: a stalled call never ended'); process.exit(1); }, 3_000);
// A fake fetch that only ends when its signal aborts, like a stalled socket.
const stalled: typeof fetch = (_u, init) =>
  new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)));
const t0 = Date.now();
await assert.rejects(timedFetch(50, stalled)('https://x'), { name: 'TimeoutError' }, 'a stall becomes an error');
assert.ok(Date.now() - t0 < 1_000, 'and fails near its limit, not later');

const fast: typeof fetch = async () => new Response('ok');
assert.equal(await (await timedFetch(50, fast)('https://x')).text(), 'ok', 'a fast call passes through');

const own = new AbortController();
const p = timedFetch(5_000, stalled)('https://x', { signal: own.signal });
own.abort(new Error('caller'));
await assert.rejects(p, /caller/, "the caller's own abort still wins");
clearTimeout(deadline);

console.log('sweep-rules: all checks passed');
