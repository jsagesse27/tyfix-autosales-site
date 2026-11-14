// src/lib/batch-rows.ts — Batch Add grid rows and how decoded VINs join them.
// Pure, so `npm run check:batch-rows` runs it under bare node.

import { DEFAULT_LISTING_STATUS, DEFAULT_VEHICLE_OWNER } from './constants.ts';
import type { VinDecodeResult } from './vpic.ts';

export interface BatchRow {
  id: string;
  vin: string;
  year: string; make: string; model: string; trim: string;
  mileage: string; price: string; body_type: string; transmission: string;
  fuel_type: string; drivetrain: string; exterior_color: string; interior_color: string;
  listing_status: string; engine: string; cylinders: string;
  doors: string; condition_notes: string;
  // Acquisition — the buy side, same fields as the single-vehicle step 1.
  // Strings throughout because these are raw <input> values; handleBatchSave
  // is the one place they become numbers, dates and booleans.
  purchase_date: string; acquisition_source: string; purchase_price: string;
  extra_fees: string;
  owner: string;
}

export const emptyBatchRow = (): BatchRow => ({
  id: crypto.randomUUID(),
  vin: '', year: '2012', make: 'Honda', model: '', trim: '',
  mileage: '100000', price: '5000', body_type: 'Sedan', transmission: 'Automatic',
  fuel_type: 'Gasoline', drivetrain: 'FWD', exterior_color: '', interior_color: '',
  listing_status: 'active', engine: '', cylinders: '',
  doors: '4', condition_notes: '',
  purchase_date: '', acquisition_source: '', purchase_price: '',
  extra_fees: '',
  owner: DEFAULT_VEHICLE_OWNER,
});

/**
 * Rows after adding decoded VINs. A VIN already in the grid, or repeated in
 * `toAdd`, is skipped and counted. A grid with nothing typed in it is replaced,
 * not appended to, so the three starter rows do not stay above the decoded ones.
 */
export function mergeDecoded(prev: BatchRow[], toAdd: VinDecodeResult[]) {
  const existingVins = new Set(prev.map(r => r.vin).filter(Boolean));
  const newRows: BatchRow[] = [];
  let skipped = 0;

  toAdd.forEach(res => {
    if (existingVins.has(res.vin)) {
      skipped++;
      return;
    }

    newRows.push({
      ...emptyBatchRow(),
      vin: res.vin,
      year: res.year || '2012',
      make: res.make || 'Honda',
      model: res.model || '',
      trim: res.trim || '',
      price: '0',
      body_type: res.body_type || 'Sedan',
      transmission: res.transmission || 'Automatic',
      fuel_type: res.fuel_type || 'Gasoline',
      drivetrain: res.drivetrain || 'FWD',
      listing_status: DEFAULT_LISTING_STATUS,
      engine: res.engine || '',
      cylinders: res.cylinders || '',
      doors: res.doors || '4',
    });
    existingVins.add(res.vin);
  });

  const currentHasData = prev.some(r => r.vin || r.model);
  return { rows: currentHasData ? [...prev, ...newRows] : newRows, skipped };
}
