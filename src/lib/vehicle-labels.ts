// src/lib/vehicle-labels.ts — the labels a listed car earns (2026-11-18).
// Pure (no React, no Supabase) so `npm run check:labels` runs it under bare node.
// Best Deal is decided in SQL (`best_deal_vehicle_ids()`, migration 20261118_01)
// because it compares against sold prices the public can't read; it arrives here
// as a set of ids. A car can carry several labels.

import type { PricePoint, VehicleLabel } from './types.ts';

export const JUST_ARRIVED_DAYS = 4;
export const FEATURED_COUNT = 3;
export const FEATURED_MIN_PHOTOS = 5;
const MILES_PER_YEAR = 10_000; // average US driving is 12–13k a year
const LOW_MILES_CAP = 130_000;
const LOW_MILES_DEFAULT = 90_000; // when the year is unreadable

/** Display order, most persuasive first. */
const ORDER: VehicleLabel[] = ['Price Reduced', 'Best Deal', 'Just Arrived', 'Low Miles', 'Featured'];

/** Miles under which this car counts as low: 10k per year of age, capped at 130k. Any car 9+ years old under 90k qualifies. */
export function lowMilesLimit(year: string, now: Date): number {
  const y = Number(year);
  if (!Number.isInteger(y) || y < 1900) return LOW_MILES_DEFAULT;
  return Math.min(LOW_MILES_CAP, MILES_PER_YEAR * Math.max(1, now.getFullYear() - y));
}

export type PriceDrop = { was: number; last: number; total: number; from: number };

/**
 * The reduction to show, or null. Only when the latest change was a drop: right
 * after a raise, "Price Reduced" would mislead. `total` is measured from the
 * highest price the car was listed at.
 */
export function priceDrop(price: number, history: PricePoint[] = []): PriceDrop | null {
  const sorted = [...history].sort((a, b) => a.changed_at.localeCompare(b.changed_at));
  const last = sorted.at(-1);
  if (!last || last.new_price !== price || last.old_price <= price) return null;
  const from = Math.max(...sorted.map((h) => h.old_price));
  return { was: last.old_price, last: last.old_price - price, total: from - price, from };
}

type LabelCar = {
  id: string; year: string; mileage: number; price: number; listed_at: string | null;
  photos?: unknown[]; price_history?: PricePoint[];
};

/** Labels for every car in the active lot. Featured needs the whole lot, so this takes all of it. */
export function assignLabels(cars: LabelCar[], bestDealIds: Set<string>, now: Date): Map<string, VehicleLabel[]> {
  const out = new Map<string, VehicleLabel[]>();
  const justArrivedAfter = now.getTime() - JUST_ARRIVED_DAYS * 86_400_000;

  for (const c of cars) {
    const labels: VehicleLabel[] = [];
    if (c.listed_at && new Date(c.listed_at).getTime() > justArrivedAfter) labels.push('Just Arrived');
    if (priceDrop(c.price, c.price_history)) labels.push('Price Reduced');
    if (bestDealIds.has(c.id)) labels.push('Best Deal');
    if (c.mileage > 0 && c.mileage < lowMilesLimit(c.year, now)) labels.push('Low Miles');
    out.set(c.id, labels);
  }

  // Featured: the strongest cars with enough photos to sell them.
  const rank = (c: LabelCar) => {
    const l = out.get(c.id)!;
    return [l.includes('Best Deal'), l.includes('Low Miles'), l.includes('Price Reduced')].map(Number);
  };
  const featured = cars
    .filter((c) => (c.photos?.length ?? 0) >= FEATURED_MIN_PHOTOS && rank(c).some(Boolean))
    .sort((a, b) => {
      const ra = rank(a), rb = rank(b);
      for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return rb[i] - ra[i];
      return (Number(b.year) || 0) - (Number(a.year) || 0) || (b.listed_at ?? '').localeCompare(a.listed_at ?? '');
    })
    .slice(0, FEATURED_COUNT);
  for (const c of featured) out.get(c.id)!.push('Featured');

  for (const [id, l] of out) out.set(id, l.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)));
  return out;
}
