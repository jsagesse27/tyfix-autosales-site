/**
 * Price math for bulk edit on the inventory list.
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
