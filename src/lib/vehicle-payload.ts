// src/lib/vehicle-payload.ts — the car form and what a save sends.
// Pure (no React, no Supabase) so `npm run check:vehicle-payload` runs it under bare node.
// Shared by the Buy screen (inventory/new) and the edit page (inventory/[id]).

import { generateVehicleSlug } from './slug.ts';
import { DEFAULT_VEHICLE_OWNER } from './constants.ts';
import type { Vehicle } from './types.ts';

export type VehicleForm = {
  year: string; make: string; model: string; trim: string; mileage: number; price: number;
  stock_number: string; vin: string; body_type: string; exterior_color: string; interior_color: string;
  transmission: string; engine: string; fuel_type: string; drivetrain: string;
  cylinders: string; doors: number; condition_notes: string;
  inspection_status: string | null; history_report_url: string;
  listing_status: string; featured_label: string;
  sort_order: number;
  // Acquisition. Only what the trimmed purchase card shows. Old title,
  // notes, repair and seller's-fee values live in `legacyLine` instead, so the
  // save payload (built from ...form) can never send or null them.
  purchase_date: string; acquisition_source: string; purchase_price: number;
  extra_fees: number;
  owner: string;
  // The sale. Shown only once the car is marked sold.
  sold_price: number; sold_date: string; sold_to: string;
};

export const emptyVehicleForm = (): VehicleForm => ({
  year: '2012', make: 'Honda', model: '', trim: '', mileage: 0, price: 0,
  stock_number: '', vin: '', body_type: 'Sedan', exterior_color: '', interior_color: '',
  transmission: 'Automatic', engine: '', fuel_type: 'Gasoline', drivetrain: 'FWD',
  cylinders: '', doors: 4, condition_notes: '',
  inspection_status: 'pass', history_report_url: '',
  listing_status: 'active', featured_label: '',
  sort_order: 0,
  purchase_date: '', acquisition_source: '', purchase_price: 0,
  extra_fees: 0,
  owner: DEFAULT_VEHICLE_OWNER,
  sold_price: 0, sold_date: '', sold_to: '',
});

/** A loaded car as form values. */
export function vehicleFormFrom(v: Vehicle): VehicleForm {
  return {
    year: v.year, make: v.make, model: v.model, trim: v.trim || '',
    mileage: v.mileage, price: v.price,
    stock_number: v.stock_number || '', vin: v.vin || '',
    body_type: v.body_type, exterior_color: v.exterior_color || '',
    interior_color: v.interior_color || '', transmission: v.transmission,
    engine: v.engine || '', fuel_type: v.fuel_type || 'Gasoline',
    drivetrain: v.drivetrain || 'FWD', cylinders: v.cylinders || '', doors: v.doors || 4,
    condition_notes: v.condition_notes || '',
    inspection_status: v.inspection_status, history_report_url: v.history_report_url || '',
    listing_status: v.listing_status, featured_label: v.featured_label || '',
    sort_order: v.sort_order,
    purchase_date: v.purchase_date || '',
    acquisition_source: v.acquisition_source || '',
    purchase_price: v.purchase_price || 0,
    extra_fees: v.extra_fees || 0,
    owner: v.owner || DEFAULT_VEHICLE_OWNER,
    sold_price: v.sold_price || 0,
    sold_date: v.sold_date || '',
    sold_to: v.sold_to || '',
  };
}

type LegacyFields = Pick<Vehicle,
  'title_on_hand' | 'title_status' | 'whats_needed' | 'repair_cost_est' | 'sellers_fee' | 'intake_notes'>;

/** Old purchase-card values on this car, shown read-only on the edit page. '' when there are none. */
export function legacyLine(v: LegacyFields): string {
  return [
    v.title_on_hand !== null && `Title on hand: ${v.title_on_hand ? 'Yes' : 'No'}`,
    v.title_status && `Title status: ${v.title_status}`,
    v.whats_needed && `Needs: ${v.whats_needed}`,
    v.repair_cost_est && `Repair est.: $${v.repair_cost_est.toLocaleString('en-US')}`,
    v.sellers_fee && `Seller's fee: $${v.sellers_fee.toLocaleString('en-US')}`,
    v.intake_notes && `Notes: ${v.intake_notes}`,
  ].filter(Boolean).join(' · ');
}

/** What a save sends to `vehicles`. `now` is an argument so the self-check does not depend on the clock. */
export function toVehiclePayload(form: VehicleForm, now: Date) {
  return {
    ...form,
    trim: form.trim || null,
    stock_number: form.stock_number || null,
    vin: form.vin || null,
    exterior_color: form.exterior_color || null,
    interior_color: form.interior_color || null,
    engine: form.engine || null,
    cylinders: form.cylinders || null,
    condition_notes: form.condition_notes || null,
    history_report_url: form.history_report_url || null,
    featured_label: form.featured_label || null,
    // Acquisition. Empty is null, not zero — "no repairs" and "nobody has
    // priced the repairs yet" are different answers and the sheet shows both.
    purchase_date: form.purchase_date || null,
    acquisition_source: form.acquisition_source.trim() || null,
    purchase_price: form.purchase_price || null,
    extra_fees: form.extra_fees || null,
    // title_on_hand, title_status, whats_needed, repair_cost_est,
    // sellers_fee and intake_notes are left out on purpose, never nulled:
    // editing an old car must not wipe what Ty recorded.
    owner: form.owner,
    sold_price: form.sold_price || null,
    sold_date: form.sold_date || null,
    sold_to: form.sold_to.trim() || null,
    updated_at: now.toISOString(),
    slug: generateVehicleSlug({
      year: form.year,
      make: form.make,
      model: form.model,
      trim: form.trim || null,
      stock_number: form.stock_number || null,
    }),
  };
}
