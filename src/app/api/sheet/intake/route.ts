import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireAdmin } from '@/lib/auth-guard';
import { createAdminClient } from '@/lib/supabase/admin';
import { syncIntakeRows, type IntakeVehicle } from '@/lib/intake-sheet';
import { VEHICLE_OWNERS } from '@/lib/constants';

/**
 * Create or update intake-sheet rows for vehicles already saved in Supabase.
 * A stock number not on the sheet gets a new row; one already there has its
 * row updated cell by cell, so purchase details filled in later reach Ty.
 *
 * This is the second path in the app that can modify Ty's book of record, so
 * it is admin-guarded like /api/sheet/link.
 *
 * THE CLIENT SENDS IDS AND NOTHING ELSE. Every value written to the sheet is
 * re-read here from Supabase, so nothing the browser claims about a purchase
 * price can reach the dealership's money columns.
 *
 * One route takes an array, so adding one car is an array of one and the batch
 * grid needs no second endpoint.
 */

/** Exactly the columns buildIntakeRow() reads. Selecting * would ship the lot. */
const COLUMNS =
  'stock_number, year, make, model, vin, mileage, purchase_date, acquisition_source, ' +
  'title_on_hand, title_status, purchase_price, whats_needed, repair_cost_est, ' +
  'extra_fees, sellers_fee, price, intake_notes, owner, sold_price, sold_date, sold_to, listing_status';

export async function POST(req: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { vehicleIds?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Expected a JSON body.' }, { status: 400 });
  }

  const ids = body.vehicleIds;
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === 'string' && id)) {
    return NextResponse.json(
      { error: 'vehicleIds must be a non-empty array of vehicle ids.' },
      { status: 400 },
    );
  }

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('vehicles')
      .select(COLUMNS)
      .in('id', ids as string[])
      // Ordered here so the sheet rows follow the stock numbers rather than
      // whatever order Postgres felt like returning.
      .order('stock_number');
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) {
      return NextResponse.json({ error: 'No such vehicles.' }, { status: 404 });
    }

    // Written in the order asked for, so the sheet rows follow the batch grid
    // rather than whatever order Postgres happened to return.
    // The select is untyped at the client, so the shape is asserted once here
    // rather than at every field. The column list above is what guarantees it.
    // The sheet shows the owner LABEL Ty reads, the database holds the value.
    // Mapped here, not in intake-sheet.ts, so that module has no app imports
    // and its self-check runs under bare node. An unknown value writes ''.
    // listing_status becomes the repair marker in What's Needed (withRepair in intake-sheet.ts).
    const vehicles = (data as unknown as (IntakeVehicle & { listing_status: string })[]).map(({ listing_status, ...v }) => ({
      ...v,
      owner: VEHICLE_OWNERS.find((o) => o.value === v.owner)?.label ?? null,
      in_repair: listing_status === 'in_repair',
    }));
    const result = await syncIntakeRows(vehicles);
    // Home's money reads the sheet through a 5-minute cache; never serve it stale after a write.
    revalidateTag('ledger', { expire: 0 });
    return NextResponse.json(result);
  } catch (err) {
    // The message names the missing credential rather than a generic failure,
    // because "it didn't work" on a first deploy is almost always that.
    const reason = err instanceof Error ? err.message : 'Could not write to the intake sheet.';
    return NextResponse.json({ error: reason }, { status: 500 });
  }
}
