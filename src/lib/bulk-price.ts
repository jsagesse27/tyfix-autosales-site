/**
 * Price math for the inventory list: bulk rules, which unsaved edits are real
 * changes, and the typo guard.
 *
 * 'set' replaces the price, 'add' raises it by dollars (negative lowers it),
 * 'percent' raises it by a percentage (negative lowers it). Prices are whole
 * dollars and never go below 0. No imports, so the self-check runs under bare
 * node: `npm run check:bulk-price`.
 */

export type PriceChange = { kind: 'set' | 'add' | 'percent'; amount: number };

export function applyPriceChange(current: number, change: PriceChange): number {
  if (!Number.isFinite(change.amount)) throw new RangeError('Price change amount must be a number.');
  const base = current || 0;
  const next =
    change.kind === 'set' ? change.amount
    : change.kind === 'add' ? base + change.amount
    : base * (1 + change.amount / 100);
  return Math.max(0, Math.round(next));
}

type PricedCar = { id: string; price: number; listing_status: string };
export type PriceEdit = { id: string; before: number; after: number };

/** The unsaved changes that would really change a price: not sold, not equal to today's price. */
export function pendingChanges(cars: PricedCar[], pending: Record<string, number>): PriceEdit[] {
  return cars
    .filter((c) => c.id in pending && c.listing_status !== 'sold' && pending[c.id] !== c.price)
    .map((c) => ({ id: c.id, before: c.price, after: pending[c.id] }));
}

/** Likely a typo: at least double, at most half, or $0 on a priced car. Warns, never blocks. */
export const bigJump = (before: number, after: number) =>
  before > 0 && (after === 0 || after >= before * 2 || after <= before / 2);
