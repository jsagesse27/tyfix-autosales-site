// src/lib/vehicle-labels.selfcheck.mts — `npm run check:labels`
// Pins the label rules: Just Arrived's 4 days, Low Miles by age, Price Reduced
// only after a drop, and Featured's top 3 with 5+ photos.

import assert from 'node:assert/strict';
import { assignLabels, lowMilesLimit, priceDrop } from './vehicle-labels.ts';

const now = new Date('2026-11-18T15:00:00.000Z');
const photos = Array(6).fill({});
const car = (id: string, over: Record<string, unknown> = {}) => ({
  id, year: '2012', mileage: 150_000, price: 3000, listed_at: '2026-10-01T12:00:00Z', photos, ...over,
});

// Low Miles: 10k per year of age, capped at 130k; 90k when the year is unreadable.
assert.equal(lowMilesLimit('2023', now), 30_000);
assert.equal(lowMilesLimit('2018', now), 80_000);
assert.equal(lowMilesLimit('2006', now), 130_000);
assert.equal(lowMilesLimit('2027', now), 10_000); // next year's model
assert.equal(lowMilesLimit('', now), 90_000);

// Price Reduced: only when the latest change was a drop; total from the highest listed price.
const h = (old_price: number, new_price: number, day: number) =>
  ({ old_price, new_price, changed_at: `2026-11-${String(day).padStart(2, '0')}T12:00:00Z` });
assert.deepEqual(priceDrop(2300, [h(2700, 2500, 2), h(2500, 2300, 9)]), { was: 2500, last: 200, total: 400, from: 2700 });
assert.equal(priceDrop(2600, [h(2500, 2600, 9)]), null, 'a raise is not a reduction');
assert.equal(priceDrop(2400, [h(2700, 2300, 2), h(2300, 2400, 9)]), null, 'below the peak, but the last change was a raise');
assert.equal(priceDrop(2300, []), null);
assert.equal(priceDrop(2000, [h(2500, 2300, 2)]), null, 'history out of step with the price shows nothing');
// Order of history rows does not matter.
assert.equal(priceDrop(2300, [h(2500, 2300, 9), h(2700, 2500, 2)])?.total, 400);

const labels = assignLabels([
  car('new', { listed_at: '2026-11-16T12:00:00Z' }),             // 2 days ago
  car('old', { listed_at: '2026-11-13T12:00:00Z' }),             // 5 days ago
  car('low', { year: '2006', mileage: 92_313 }),
  car('zero', { mileage: 0 }),                                   // mileage never entered
  car('deal'),
  car('cut', { price: 2300, price_history: [h(2500, 2300, 9)] }),
  car('fewpics', { year: '2023', mileage: 24_000, photos: [{}] }),
], new Set(['deal']), now);

assert.deepEqual(labels.get('new'), ['Just Arrived']);
assert.deepEqual(labels.get('old'), []);
assert.deepEqual(labels.get('zero'), []);
assert.deepEqual(labels.get('low'), ['Low Miles', 'Featured']);
assert.deepEqual(labels.get('deal'), ['Best Deal', 'Featured']);
assert.deepEqual(labels.get('cut'), ['Price Reduced', 'Featured']);
assert.deepEqual(labels.get('fewpics'), ['Low Miles'], 'under 5 photos is never featured');

// Featured: at most 3, Best Deal ranks first, then Low Miles, then newer year.
const lot = assignLabels([
  car('a', { year: '2010', mileage: 50_000 }),
  car('b', { year: '2015', mileage: 50_000 }),
  car('c', { year: '2008', mileage: 50_000 }),
  car('d', { year: '2005' }),
], new Set(['d']), now);
const featured = [...lot].filter(([, l]) => l.includes('Featured')).map(([id]) => id).sort();
assert.deepEqual(featured, ['a', 'b', 'd']);

console.log('vehicle-labels.selfcheck — ok');
