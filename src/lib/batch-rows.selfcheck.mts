// src/lib/batch-rows.selfcheck.mts — `npm run check:batch-rows`
// Pins how decoded VINs join the Batch Add grid: duplicates are skipped and
// counted (against the grid and within one decode), an untouched grid is
// replaced, a grid with data is appended to, and missing decode fields get defaults.

import assert from 'node:assert/strict';
import { emptyBatchRow, mergeDecoded } from './batch-rows.ts';
import type { VinDecodeResult } from './vpic.ts';

const dec = (vin: string, over: Partial<VinDecodeResult> = {}): VinDecodeResult => ({
  vin, year: '2015', make: 'Toyota', model: 'Camry', trim: '', body_type: '', transmission: '',
  fuel_type: '', drivetrain: '', cylinders: '', doors: '', engine: '', ...over,
});

// The three empty starter rows are replaced.
const starter = [emptyBatchRow(), emptyBatchRow(), emptyBatchRow()];
const first = mergeDecoded(starter, [dec('A1'), dec('B2')]);
assert.equal(first.rows.length, 2);
assert.equal(first.skipped, 0);
assert.deepEqual(first.rows.map(r => r.vin), ['A1', 'B2']);

// A decoded row gets price 0 (a "check this" value) and defaults for blanks.
const r = first.rows[0];
assert.equal(r.price, '0');
assert.equal(r.body_type, 'Sedan');
assert.equal(r.transmission, 'Automatic');
assert.equal(r.doors, '4');
assert.equal(r.model, 'Camry');
assert.notEqual(first.rows[0].id, first.rows[1].id);

// A grid with data is appended to; a VIN already there and a VIN repeated in the same decode are both skipped.
const second = mergeDecoded(first.rows, [dec('A1'), dec('C3'), dec('C3')]);
assert.deepEqual(second.rows.map(r => r.vin), ['A1', 'B2', 'C3']);
assert.equal(second.skipped, 2);

// A typed model with no VIN counts as data, so the row is kept.
const typed = [{ ...emptyBatchRow(), model: 'Civic' }];
assert.equal(mergeDecoded(typed, [dec('D4')]).rows.length, 2);

console.log('batch-rows.selfcheck — ok');
