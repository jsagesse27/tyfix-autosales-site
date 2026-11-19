// src/lib/vehicle-payload.selfcheck.mts — `npm run check:vehicle-payload`
// Pins what a car save sends: empties become null, the six legacy purchase
// columns are never in the payload (editing an old car must not wipe them),
// owner and sale fields pass through, and the slug matches generateVehicleSlug.

import assert from 'node:assert/strict';
import { emptyVehicleForm, legacyLine, toVehiclePayload } from './vehicle-payload.ts';
import { generateVehicleSlug } from './slug.ts';

const now = new Date('2026-11-13T15:00:00.000Z');

// Blanks become null.
const blank = toVehiclePayload({ ...emptyVehicleForm(), model: 'Civic', acquisition_source: '  ', sold_to: ' ' }, now);
for (const k of [
  'trim', 'stock_number', 'vin', 'exterior_color', 'interior_color', 'engine', 'cylinders',
  'condition_notes', 'repair_since', 'purchase_date', 'acquisition_source',
  'purchase_price', 'extra_fees', 'sold_price', 'sold_date', 'sold_to',
] as const) {
  assert.equal(blank[k], null, `${k} should be null when blank`);
}

// Never sent: the columns dropped by 20261118_02 (the save would fail), and repair_days,
// which only the trigger writes (20261118_04).
for (const k of ['featured_label', 'inspection_status', 'history_report_url', 'repair_days']) {
  assert.ok(!(k in blank), `${k} must not be in the payload`);
}

// The six legacy columns are never sent, not even as null.
for (const k of ['title_on_hand', 'title_status', 'whats_needed', 'repair_cost_est', 'sellers_fee', 'intake_notes']) {
  assert.ok(!(k in blank), `${k} must not be in the payload`);
}

// Set values pass through.
const sold = toVehiclePayload({
  ...emptyVehicleForm(), model: 'Accord', trim: 'EX', stock_number: 'TF-0123', owner: 'suave',
  purchase_price: 2400, extra_fees: 350, sold_price: 4500, sold_date: '2026-11-10', sold_to: ' Jane Doe 5551234567 ',
}, now);
assert.equal(sold.owner, 'suave');
assert.equal(sold.purchase_price, 2400);
assert.equal(sold.extra_fees, 350);
assert.equal(sold.sold_price, 4500);
assert.equal(sold.sold_date, '2026-11-10');
assert.equal(sold.sold_to, 'Jane Doe 5551234567');
assert.equal(sold.updated_at, '2026-11-13T15:00:00.000Z');
// With a stock number the slug is deterministic (without one it gets a random suffix).
assert.equal(sold.slug, generateVehicleSlug({ year: '2012', make: 'Honda', model: 'Accord', trim: 'EX', stock_number: 'TF-0123' }));

// The read-only line of old values.
const none = { title_on_hand: null, title_status: null, whats_needed: null, repair_cost_est: null, sellers_fee: null, intake_notes: null };
assert.equal(legacyLine({ ...none, title_on_hand: false, repair_cost_est: 1200 }), 'Title on hand: No · Repair est.: $1,200');
assert.equal(legacyLine(none), '');

console.log('vehicle-payload.selfcheck — ok');
