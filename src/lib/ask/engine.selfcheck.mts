// src/lib/ask/engine.selfcheck.mts — `npm run check:ask`
// Tests the engine, not the model: the golden questions in the Phase 3 plan
// test that the model asks the engine the right thing.
import assert from 'node:assert/strict';
import { runLookup, toAskCars, toAskLeads, priceBand, LookupError, type LeadRow } from './engine.ts';
import type { CarFacts } from '../ledger-rules.ts';

const car = (o: Partial<CarFacts> & { make: string }): CarFacts => ({
  row: 0, stock: null, year: '2012', model: 'x', owner: 'Ty', source: 'Adesa', purchaseDate: '2026-01-01',
  totalIntoCar: 2000, askingPrice: null, soldPrice: null, soldDate: null, profit: null, state: 'in_stock', daysHeld: null,
  ...o,
});
const sold = (make: string, soldDate: string, profit: number | null, extra: Partial<CarFacts> = {}) =>
  car({ make, soldDate, profit, state: 'sold', soldPrice: 4000, daysHeld: 10, ...extra });

const cars = toAskCars(
  [
    sold('honda', '2026-03-05', 1000, { source: 'Adesa', daysHeld: 10 }),
    sold('honda', '2026-04-02', 1500, { source: 'Adesa', daysHeld: 20 }),
    sold('honda', '2026-04-20', 2030, { source: 'Nepa', daysHeld: 30 }),
    sold('honda', '2026-05-01', null, { source: 'Nepa' }),
    sold('nissan', '2026-04-11', 500, { source: 'Nepa', daysHeld: 5 }),
    sold('nissan', '2026-04-12', 700, { source: 'Nepa', daysHeld: 7 }),
    sold('nissan', '2026-06-01', 900, { source: 'Sonny', daysHeld: 40 }),
    sold('nissan', '2026-06-02', 300, { source: 'Sonny', daysHeld: 2 }),
    sold('chevrolet', '2026-06-03', 100, { source: 'Tow', soldPrice: 2500 }),
    sold('bmw', '2026-06-04', 4000, { owner: 'Suave', soldPrice: 9000 }),
    car({ make: 'ford', purchaseDate: '2026-10-01', askingPrice: 4500 }),
    car({ make: 'ford', purchaseDate: '2026-11-10', askingPrice: 6000 }),
    car({ make: 'kia', purchaseDate: '2026-09-01', state: 'in_repair' }),
    car({ make: 'audi', state: 'junked' }),
    car({ make: 'jeep', state: 'kept', year: 'n/a' }),
  ],
  '2026-11-13',
);
assert.equal(cars.length, 15);
assert.equal(cars[10].daysOnLot, 43, 'owned car: purchase to today');
assert.equal(cars[0].daysOnLot, 10, 'sold car: purchase to sale');
assert.equal(cars[14].year, null, 'a year that is not a year is null');
assert.equal(cars[11].priceBand, '$5–8k');
assert.equal(priceBand(2999), 'under $3k');
assert.equal(priceBand(8000), '$8k+');
assert.ok(!('soldTo' in cars[0]) && !('sourceRaw' in cars[0]), 'no buyer or raw source');

const leadRow = (o: Partial<LeadRow>): LeadRow => ({
  lead_type: 'inquiry', status: 'new', created_at: '2026-11-02T15:00:00Z', lost_reason: null, vehicle: null, activity: [], ...o,
});
const leads = toAskLeads([
  leadRow({ activity: [{ kind: 'note', created_at: '2026-11-02T15:30:00Z' }, { kind: 'call', created_at: '2026-11-02T17:00:00Z' }] }),
  leadRow({ activity: [{ kind: 'text', created_at: '2026-11-02T16:00:00Z' }] }),
  leadRow({ lead_type: 'chatbot', vehicle: { make: 'Chevy', model: 'Malibu' } }),
  leadRow({ lead_type: 'trade-in', status: 'lost', lost_reason: 'x'.repeat(200) }),
  leadRow({ status: 'contacted' }),
  leadRow({ status: 'sold', created_at: '2026-10-05T03:00:00Z' }),
  leadRow({ status: 'appointment' }),
  leadRow({ status: 'showed' }),
  leadRow({ lead_type: 'autoconnect' }),
  leadRow({ lead_type: 'subscriber' }),
]);
const data = { cars, leads };

assert.equal(leads.length, 9, 'newsletter sign-ups are not leads');
assert.equal(leads[0].hoursToFirstContact, 2, 'first call or text, not a note');
assert.equal(leads[1].hoursToFirstContact, 1);
assert.equal(leads[2].carMake, 'chevrolet');
assert.equal((leads[3].lostReason as string).length, 80);
assert.equal(leads[5].createdMonth, '2026-10', 'New York month: 03:00 UTC Oct 5 is still Oct 4 in New York');
assert.equal(leads[0].weekday, 'Monday');
for (const l of leads) for (const k of Object.keys(l)) assert.ok(!/name|phone|email|message|notes|extra|body/i.test(k), k);

// Count by make (Ty's cars by default).
const byMake = runLookup({ dataset: 'cars', filters: [{ field: 'state', op: 'equals', value: 'sold' }], groupBy: ['make'], limit: 1 }, data);
assert.deepEqual(byMake.rows, [['honda', 4]], 'honda and nissan tie at 4; desc then first seen');
assert.match(byMake.note, /Ty’s cars only/);
assert.match(runLookup({ dataset: 'cars', owner: 'all', groupBy: ['make'] }, data).note, /Both owners/);
assert.equal(
  runLookup({ dataset: 'cars', filters: [{ field: 'make', op: 'equals', value: 'bmw' }], measure: { fn: 'count' } }, data).rows[0][0],
  0,
  "Suave's BMW is not Ty's",
);

// Sum of profit by sold month, one make; the sale with no profit is left out and named.
const honda = runLookup(
  { dataset: 'cars', filters: [{ field: 'make', op: 'equals', value: 'Honda' }], groupBy: ['soldMonth'], measure: { fn: 'sum', field: 'profit' }, limit: 1 },
  data,
);
assert.deepEqual(honda.columns, ['sold month', 'sum of profit', 'records']);
assert.deepEqual(honda.rows, [['2026-04', 3530, 2]]);
assert.match(honda.note, /1 record has no profit figure/);

// "Chevy" finds Chevrolet; "Adesa li" finds Adesa.
assert.equal(runLookup({ dataset: 'cars', filters: [{ field: 'make', op: 'equals', value: 'Chevy' }], measure: { fn: 'count' } }, data).rows[0][0], 1);
assert.equal(runLookup({ dataset: 'cars', filters: [{ field: 'source', op: 'equals', value: 'Adesa li' }, { field: 'state', op: 'equals', value: 'sold' }], measure: { fn: 'count' } }, data).rows[0][0], 2);

// Average days by source, with minCount dropping thin groups.
const bySource = runLookup(
  { dataset: 'cars', filters: [{ field: 'state', op: 'equals', value: 'sold' }], groupBy: ['source'], measure: { fn: 'avg', field: 'daysOnLot' }, minCount: 3 },
  data,
);
assert.deepEqual(bySource.rows, [['Nepa', 13, 4]]);
assert.match(bySource.note, /3 groups with fewer than 3 left out/);

// Median, even and odd.
assert.equal(runLookup({ dataset: 'cars', filters: [{ field: 'make', op: 'equals', value: 'nissan' }], measure: { fn: 'median', field: 'profit' } }, data).rows[0][0], 600);
assert.equal(runLookup({ dataset: 'cars', filters: [{ field: 'make', op: 'equals', value: 'honda' }], measure: { fn: 'median', field: 'profit' } }, data).rows[0][0], 1500);

// Ranges, before and after, in.
assert.equal(runLookup({ dataset: 'cars', filters: [{ field: 'soldMonth', op: 'range', min: '2026-04', max: '2026-05' }], measure: { fn: 'count' } }, data).rows[0][0], 5);
assert.equal(runLookup({ dataset: 'cars', filters: [{ field: 'daysOnLot', op: 'after', value: '30' }], measure: { fn: 'count' } }, data).rows[0][0], 3);
assert.equal(runLookup({ dataset: 'cars', filters: [{ field: 'state', op: 'in', values: ['in_stock', 'in_repair'] }], measure: { fn: 'count' } }, data).rows[0][0], 3);

// A list: cars over 30 days, oldest first.
const old = runLookup(
  { dataset: 'cars', filters: [{ field: 'state', op: 'in', values: ['in_stock', 'in_repair'] }, { field: 'daysOnLot', op: 'after', value: '30' }], sort: { by: 'daysOnLot', dir: 'desc' } },
  data,
);
assert.deepEqual(old.rows.map((r) => r[2]), ['kia', 'ford']);

// The 50-row cap.
const many = { cars: Array.from({ length: 80 }, (_, i) => ({ ...cars[0], stock: `TF-${i}` })), leads };
assert.equal(runLookup({ dataset: 'cars', limit: 50 }, many).rows.length, 50);
assert.match(runLookup({ dataset: 'cars' }, many).note, /Showing 50 of 80/);
assert.throws(() => runLookup({ dataset: 'cars', limit: 500 }, many), LookupError);

// Leads: average hours to first contact; count by type.
assert.equal(runLookup({ dataset: 'leads', measure: { fn: 'avg', field: 'hoursToFirstContact' } }, data).rows[0][0], 1.5);
assert.equal(runLookup({ dataset: 'leads', groupBy: ['type'], limit: 1 }, data).rows[0][1], 6);

// Rejections: unknown field, a car field on leads, a sum of text, bad numbers.
assert.throws(() => runLookup({ dataset: 'cars', groupBy: ['phone'] }, data), LookupError);
assert.throws(() => runLookup({ dataset: 'leads', groupBy: ['make'] }, data), /leads has no field make/);
assert.throws(() => runLookup({ dataset: 'cars', measure: { fn: 'sum', field: 'make' } }, data), /needs a numeric field/);
assert.throws(() => runLookup({ dataset: 'cars', measure: { fn: 'sum' } }, data), /needs a numeric field/);
assert.throws(() => runLookup({ dataset: 'cars', filters: [{ field: 'profit', op: 'after', value: 'lots' }] }, data), /not a number/);
assert.throws(() => runLookup({ dataset: 'sql', query: 'drop table leads' }, data), LookupError);

console.log('ask engine: all checks passed');
