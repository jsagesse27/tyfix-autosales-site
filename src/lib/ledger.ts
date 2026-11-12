// Server-only (it reads the sheet with the service account): Home's money,
// from Ty's intake sheet through the same rules as JOVIS's collector.
import { unstable_cache } from 'next/cache';
import { readGrid } from './intake-sheet';
import { parseLedger, type LedgerCar } from './ledger-rules';

/**
 * Every car on the sheet, cached 5 minutes under tag `ledger`. The admin's
 * sheet writes expire the tag, so a save shows on Home at once. Throws when
 * the sheet can't be read; Home shows "Sheet unreachable" rather than a
 * backup number.
 * shortcut: no Supabase fallback for money; add one when Phase 3's car ledger copy exists in Supabase.
 */
export const getLedger = unstable_cache(
  async (): Promise<{ cars: LedgerCar[]; drops: Record<string, number>; readAt: string }> => {
    const { cars, drops } = parseLedger(await readGrid());
    return { cars, drops, readAt: new Date().toISOString() };
  },
  ['ledger'],
  { revalidate: 300, tags: ['ledger'] },
);
