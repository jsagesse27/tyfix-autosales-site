// src/lib/bulk-price.selfcheck.mts — `npm run check:bulk-price`
// Pins the bulk-edit price math: set, raise and lower by dollars or percent,
// whole-dollar rounding, and the floor at 0.

import assert from 'node:assert/strict';
import { applyPriceChange, bigJump, pendingChanges } from './bulk-price.ts';

assert.equal(applyPriceChange(4500, { kind: 'set', amount: 3999 }), 3999);
assert.equal(applyPriceChange(4500, { kind: 'add', amount: 250 }), 4750);
assert.equal(applyPriceChange(4500, { kind: 'add', amount: -200 }), 4300);
assert.equal(applyPriceChange(4500, { kind: 'percent', amount: 10 }), 4950);
// 4995 × 0.9 = 4495.5 → whole dollars.
assert.equal(applyPriceChange(4995, { kind: 'percent', amount: -10 }), 4496);
assert.equal(applyPriceChange(150, { kind: 'add', amount: -200 }), 0);
assert.equal(applyPriceChange(1000, { kind: 'percent', amount: -150 }), 0);
assert.equal(applyPriceChange(0, { kind: 'percent', amount: 10 }), 0);
assert.equal(applyPriceChange(0, { kind: 'add', amount: 500 }), 500);
assert.equal(applyPriceChange(4500, { kind: 'set', amount: 3999.6 }), 4000);
assert.throws(() => applyPriceChange(4500, { kind: 'add', amount: Number.NaN }), RangeError);

// Unsaved changes: unchanged prices, sold cars and ids with no car drop out.
const cars = [
  { id: 'a', price: 3000, listing_status: 'active' },
  { id: 'b', price: 2500, listing_status: 'hidden' },
  { id: 'c', price: 4000, listing_status: 'sold' },
];
assert.deepEqual(
  pendingChanges(cars, { a: 2800, b: 2500, c: 3500, ghost: 1000 }),
  [{ id: 'a', before: 3000, after: 2800 }],
);
assert.deepEqual(pendingChanges(cars, {}), []);

// Typo guard: double or more, half or less, or $0 on a priced car.
assert.equal(bigJump(2500, 25000), true);
assert.equal(bigJump(2500, 2300), false);
assert.equal(bigJump(1300, 650), true);
assert.equal(bigJump(0, 3000), false, 'a first price is not a jump');
assert.equal(bigJump(3000, 0), true);

console.log('bulk-price.selfcheck — ok');
