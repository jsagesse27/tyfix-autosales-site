// src/lib/lead-rules.selfcheck.mts — `npm run check:lead-rules`
import assert from 'node:assert/strict';
import { nextFollowUp, leadLight, isLeadStatus, LEAD_STATUSES } from './lead-rules.ts';

const now = new Date('2026-11-12T15:00:00Z'); // 10:00 AM in New York
const iso = (d: Date | null) => (d ? d.toISOString() : null);

// Every row of the follow-up table.
assert.equal(iso(nextFollowUp('new', { now })), '2026-11-12T16:00:00.000Z');
assert.equal(iso(nextFollowUp('contacted', { now })), '2026-11-15T15:00:00.000Z');
assert.equal(
  iso(nextFollowUp('appointment', { now, appointmentAt: new Date('2026-11-14T19:30:00Z') })),
  '2026-11-15T19:30:00.000Z',
);
assert.equal(iso(nextFollowUp('appointment', { now })), '2026-11-13T15:00:00.000Z');
assert.equal(iso(nextFollowUp('showed', { now })), '2026-11-14T15:00:00.000Z');
assert.equal(iso(nextFollowUp('sold', { now })), '2026-11-19T15:00:00.000Z');
assert.equal(nextFollowUp('lost', { now }), null);

// Lights.
const lead = (at: string | null, status = 'contacted') => ({ status, next_follow_up_at: at });
assert.equal(leadLight(lead(null), now), 'green');
assert.equal(leadLight(lead('2026-11-12T14:59:00Z'), now), 'red'); // past, same day
assert.equal(leadLight(lead('2026-11-12T15:00:00Z'), now), 'red'); // due this minute
assert.equal(leadLight(lead('2026-11-13T04:59:00Z'), now), 'yellow'); // 11:59 PM NY tonight
assert.equal(leadLight(lead('2026-11-13T05:00:00Z'), now), 'green'); // NY midnight = tomorrow
assert.equal(leadLight(lead('2026-11-12T16:00:00Z', 'closed'), now), null);
assert.equal(leadLight(lead(null, 'closed'), now), null);
assert.equal(leadLight({ status: 'new', next_follow_up_at: '2026-11-12T14:00:00Z', lead_type: 'subscriber' }, now), null);
assert.equal(leadLight({ status: 'new', next_follow_up_at: '2026-11-12T14:00:00Z', lead_type: 'trade-in' }, now), 'red');
// Just before New York midnight, a follow-up at 12:30 AM is tomorrow: green.
assert.equal(leadLight(lead('2026-11-13T05:30:00Z'), new Date('2026-11-13T04:50:00Z')), 'green');

// Status guard: the six, never the legacy one or the old type's `appointment_set`.
assert.deepEqual([...LEAD_STATUSES], ['new', 'contacted', 'appointment', 'showed', 'sold', 'lost']);
assert.ok(isLeadStatus('sold'));
for (const bad of ['closed', 'appointment_set', '', null, 42]) assert.ok(!isLeadStatus(bad), String(bad));

console.log('lead-rules: all checks passed');
