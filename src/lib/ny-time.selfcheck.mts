// src/lib/ny-time.selfcheck.mts — `npm run check:ny-time`
import assert from 'node:assert/strict';
import { nyDateKey, addDaysKey, parseTime12, nyLocalToUtc, nyEndOfDay } from './ny-time.ts';

const iso = (d: Date) => d.toISOString();

// 12-hour parsing, including the two noon/midnight traps.
assert.deepEqual(parseTime12('10:00 AM'), { h: 10, m: 0 });
assert.deepEqual(parseTime12('12:30 PM'), { h: 12, m: 30 });
assert.deepEqual(parseTime12('12:00 AM'), { h: 0, m: 0 });
assert.deepEqual(parseTime12('1:15 pm'), { h: 13, m: 15 });
for (const bad of ['13:00 PM', '10:00', '0:30 AM', '10:60 AM', '', '10:00 XM']) {
  assert.throws(() => parseTime12(bad), RangeError, bad);
}

// Winter (EST, UTC-5) and summer (EDT, UTC-4).
assert.equal(iso(nyLocalToUtc('2026-01-15', '10:00 AM')), '2026-01-15T15:00:00.000Z');
assert.equal(iso(nyLocalToUtc('2026-07-15', '10:00 AM')), '2026-07-15T14:00:00.000Z');
// DST change days in 2026: spring forward Mar 8, fall back Nov 1.
assert.equal(iso(nyLocalToUtc('2026-03-08', '10:00 AM')), '2026-03-08T14:00:00.000Z');
assert.equal(iso(nyLocalToUtc('2026-03-07', '10:00 AM')), '2026-03-07T15:00:00.000Z');
assert.equal(iso(nyLocalToUtc('2026-11-01', '10:00 AM')), '2026-11-01T15:00:00.000Z');
assert.equal(iso(nyLocalToUtc('2026-10-31', '10:00 AM')), '2026-10-31T14:00:00.000Z');
assert.equal(iso(nyLocalToUtc('2026-11-12', '12:00 AM')), '2026-11-12T05:00:00.000Z');

// "Today" in New York flips at New York midnight, not UTC midnight.
assert.equal(nyDateKey(new Date('2026-11-13T04:59:59Z')), '2026-11-12');
assert.equal(nyDateKey(new Date('2026-11-13T05:00:00Z')), '2026-11-13');
assert.equal(nyDateKey(new Date('2026-07-01T03:59:59Z')), '2026-06-30');
assert.equal(iso(nyEndOfDay(new Date('2026-11-12T22:00:00Z'))), '2026-11-13T05:00:00.000Z');
assert.equal(iso(nyEndOfDay(new Date('2026-10-31T22:00:00Z'))), '2026-11-01T04:00:00.000Z');

assert.equal(addDaysKey('2026-12-31', 1), '2027-01-01');
assert.equal(addDaysKey('2026-03-01', -1), '2026-02-28');
assert.throws(() => nyLocalToUtc('11/12/2026', '10:00 AM'), RangeError);

console.log('ny-time: all checks passed');
