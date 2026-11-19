// src/app/admin/inventory/price-io.ts — saving and undoing a batch of price
// changes from the Cars list. Moved out of BulkEditBar (2026-11-18) so a typed
// price, a bulk rule and Undo all take one path. Browser side.
import type { createClient } from '@/lib/supabase/client';
import type { Notice } from '@/components/admin/Notices';
import type { PriceEdit } from '@/lib/bulk-price';
import { clearCacheByKey } from '../actions';

type Db = ReturnType<typeof createClient>;

export const NOT_SAVED = 'Not saved: you may be signed out. Refresh and sign in, then try again.';

const s = (n: number) => (n === 1 ? '' : 's');

/**
 * Asking Price to the intake sheet for these cars, as one summary line: twenty
 * per-row lines would bury the result. Cars with no stock number are named,
 * because the route has nothing to key their row on.
 */
async function syncSheet(ids: string[], stockOf: Map<string, string | null>, names: Map<string, string>): Promise<Notice[]> {
  const lines: Notice[] = [];
  const toSheet = ids.filter((id) => stockOf.get(id));
  const noStock = ids.filter((id) => !stockOf.get(id));
  if (noStock.length) lines.push({ tone: 'warn', text: `Not on the sheet (no stock number): ${noStock.map((id) => names.get(id)).join(', ')}.` });
  if (!toSheet.length) return lines;
  try {
    const res = await fetch('/api/sheet/intake', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vehicleIds: toSheet }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not write to the intake sheet.');
    const updated: { cells: number }[] = data.updated ?? [];
    const appended: unknown[] = data.appended ?? [];
    const synced = updated.filter((u) => u.cells > 0).length;
    lines.push({ tone: 'ok', text: `Intake sheet: ${synced} synced, ${updated.length - synced} already matched${
      appended.length ? `, ${appended.length} added as new rows` : ''}.` });
    for (const sk of (data.skipped ?? []) as { stockNumber: string; reason: string }[]) {
      lines.push({ tone: 'warn', text: `${sk.stockNumber || 'a vehicle'}: ${sk.reason}` });
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Could not write to the intake sheet.';
    lines.push({ tone: 'fail', text: `Prices are saved, but the intake sheet was not updated: ${reason}` });
  }
  return lines;
}

/** Save each change (one update per car: each new price differs), then the sheet. */
export async function savePrices(
  db: Db, edits: PriceEdit[], names: Map<string, string>, stockOf: Map<string, string | null>,
): Promise<{ lines: Notice[]; saved: PriceEdit[] }> {
  const now = new Date().toISOString();
  // `.select('id')` because row security blocks a signed-out write with no error, just 0 rows.
  const results = await Promise.all(edits.map((e) =>
    db.from('vehicles').update({ price: e.after, updated_at: now }).eq('id', e.id).select('id')
      .then(({ data, error }) => ({ e, error: error?.message ?? (data?.length ? null : NOT_SAVED) }))));
  const saved = results.filter((r) => !r.error).map((r) => r.e);
  const lines: Notice[] = [
    ...(saved.length ? [{ tone: 'ok' as const, text: `New price saved on ${saved.length} car${s(saved.length)}.` }] : []),
    ...results.filter((r) => r.error).map((r): Notice => ({ tone: 'fail', text: `${names.get(r.e.id)}: ${r.error}` })),
  ];
  if (saved.length) {
    lines.push(...await syncSheet(saved.map((e) => e.id), stockOf, names));
    await clearCacheByKey('vehicles');
  }
  return { lines, saved };
}

/**
 * Put a saved batch back (revert_price_changes, migration 20261118_03): only
 * cars still at their new price, with both history rows removed. Then the sheet.
 */
export async function undoPrices(
  db: Db, batch: PriceEdit[], names: Map<string, string>, stockOf: Map<string, string | null>,
): Promise<Notice[]> {
  const { data, error } = await db.rpc('revert_price_changes', { changes: batch });
  if (error) return [{ tone: 'fail', text: `Not undone: ${error.message}` }];
  const done = new Set(((data ?? []) as { vehicle_id: string }[]).map((r) => r.vehicle_id));
  const left = batch.filter((e) => !done.has(e.id));
  const lines: Notice[] = [
    ...(done.size ? [{ tone: 'ok' as const, text: `Undone on ${done.size} car${s(done.size)}.` }] : []),
    // Zero reverted and nothing changed since looks the same as a signed-out call; say both.
    ...(left.length ? [{ tone: 'warn' as const, text: `Left as is (changed since, or you are signed out): ${left.map((e) => names.get(e.id)).join(', ')}.` }] : []),
  ];
  if (done.size) {
    lines.push(...await syncSheet([...done], stockOf, names));
    await clearCacheByKey('vehicles');
  }
  return lines;
}
