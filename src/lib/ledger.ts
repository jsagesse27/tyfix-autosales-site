// Server-only (it reads the sheet with the service account): Home's money,
// from Ty's intake sheet through the same rules as JOVIS's collector.
import { unstable_cache } from 'next/cache';
import { readGrid } from './intake-sheet';
import { parseLedger, toFacts, type LedgerCar } from './ledger-rules';
import { createAdminClient } from './supabase/admin';

export type Ledger = {
  cars: LedgerCar[];
  drops: Record<string, number>;
  readAt: string;
  /** 'snapshot' = the sheet was unreachable and this is the last good copy, as of readAt. */
  source: 'sheet' | 'snapshot';
};

/**
 * The sheet, cached 5 minutes under tag `ledger`. The admin's sheet writes
 * expire the tag, so a save shows on Home at once. Each good read also
 * overwrites the one-row `ledger_snapshot`, so at most one write per 5 minutes.
 */
const readSheet = unstable_cache(
  async (): Promise<Ledger> => {
    const parsed = parseLedger(await readGrid());
    const { drops } = parsed;
    const db = createAdminClient();
    // The admin's repair clock, by stock number, for daysOnLot(). A failed read costs the pause, never the ledger.
    const { data: repairs, error: repairError } = await db.from('vehicles')
      .select('stock_number, repair_since, repair_days')
      .not('stock_number', 'is', null)
      .or('repair_since.not.is.null,repair_days.gt.0');
    if (repairError) console.error('Repair clock read failed:', repairError.message);
    const clock = new Map((repairs ?? []).map((r) => [String(r.stock_number).toUpperCase(), r]));
    const cars = parsed.cars.map((c) => {
      const r = c.stock ? clock.get(c.stock.toUpperCase()) : undefined;
      return r ? { ...c, repairSince: r.repair_since as string | null, repairDays: r.repair_days as number } : c;
    });
    const readAt = new Date().toISOString();
    // Without Sold To or the raw source: nothing that reads the snapshot needs buyer names or phones.
    const { error } = await db
      .from('ledger_snapshot')
      .upsert({ id: 1, cars: cars.map(toFacts), read_at: readAt });
    if (error) console.error('Ledger snapshot save failed:', error.message);
    return { cars, drops, readAt, source: 'sheet' };
  },
  ['ledger'],
  { revalidate: 300, tags: ['ledger'] },
);

/** Every car on the sheet; the last good copy when the sheet is down. Throws only when neither exists. */
export async function getLedger(): Promise<Ledger> {
  try {
    return await readSheet();
  } catch (sheetError) {
    const { data } = await createAdminClient().from('ledger_snapshot').select('cars, read_at').eq('id', 1).maybeSingle();
    if (!data) throw sheetError;
    console.error('Sheet read failed, using the snapshot:', sheetError instanceof Error ? sheetError.message : 'unknown error');
    const cars = (data.cars as Omit<LedgerCar, 'soldTo' | 'sourceRaw'>[]).map((c) => ({ ...c, soldTo: null, sourceRaw: null }));
    return { cars, drops: {}, readAt: data.read_at, source: 'snapshot' };
  }
}
