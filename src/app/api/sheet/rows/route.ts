import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth-guard';
import { linkedRowFor, unlinkedRows } from '@/lib/intake-sheet';

/**
 * Sheet rows that still need a stock number, newest purchase first.
 *
 * Feeds the picker the admin sees after saving a new vehicle. Admin-only: this
 * returns the dealership's purchase history, which is not public.
 */
export async function GET(req: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    // One sheet read each, so the picker can say "already linked to row 143"
    // rather than offering a link that would be refused a click later.
    const stock = new URL(req.url).searchParams.get('stock') ?? '';
    const [linked, rows] = await Promise.all([linkedRowFor(stock), unlinkedRows()]);
    return NextResponse.json({ linked, rows });
  } catch (err) {
    // The message names the missing credential rather than a generic failure,
    // because "it didn't work" on a first deploy is almost always that.
    const reason = err instanceof Error ? err.message : 'Could not read the intake sheet.';
    return NextResponse.json({ error: reason }, { status: 500 });
  }
}
