// src/lib/bulk-price.selfcheck.mts — `npm run check:bulk-price`
// Pins the bulk-edit price math: set, raise and lower by dollars or percent,
// whole-dollar rounding, and the floor at 0.

import assert from 'node:assert/strict';
import { applyPriceChange } from './bulk-price.ts';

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

console.log('bulk-price.selfcheck — ok');
