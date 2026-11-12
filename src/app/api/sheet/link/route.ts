import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireAdmin } from '@/lib/auth-guard';
import { linkStockNumber } from '@/lib/intake-sheet';

/**
 * Write one stock number onto one intake-sheet row.
 *
 * This is the only path in the app that can modify Ty's book of record, so it
 * is admin-guarded and the two safety rules (fill-only, unique) live in
 * intake-sheet.ts where they cannot be skipped by a future caller.
 *
 * A refusal is a 409, not a 500: "that row is already taken" is a normal
 * answer the admin needs to read and act on, not a fault.
 */
export async function POST(req: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { row?: unknown; stockNumber?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Expected a JSON body.' }, { status: 400 });
  }

  const row = Number(body.row);
  const stockNumber = typeof body.stockNumber === 'string' ? body.stockNumber : '';
  if (!Number.isInteger(row) || row < 2) {
    return NextResponse.json({ error: 'row must be a sheet row number.' }, { status: 400 });
  }
  if (!stockNumber.trim()) {
    return NextResponse.json({ error: 'stockNumber is required.' }, { status: 400 });
  }

  try {
    const result = await linkStockNumber(row, stockNumber);
    // Home's money reads the sheet through a 5-minute cache; never serve it stale after a write.
    revalidateTag('ledger', { expire: 0 });
    if (!result.ok) {
      return NextResponse.json({ error: result.reason }, { status: 409 });
    }
    return NextResponse.json(result);
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Could not write to the intake sheet.';
    return NextResponse.json({ error: reason }, { status: 500 });
  }
}
