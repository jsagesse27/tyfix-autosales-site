// src/lib/sweep-rules.selfcheck.mts — `npm run check:sweep`
import assert from 'node:assert/strict';
import { firstName, carOf, pushPlan, shouldRelease, BURST, type PushPayload } from './sweep-rules.ts';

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

console.log('sweep-rules: all checks passed');
