import { createPublicClient } from '@/lib/supabase/public';
import { NextResponse } from 'next/server';

/**
 * GET /api/appointments/vehicles
 * Returns active inventory formatted for the booking dropdown.
 * Public, lightweight — no PII.
 */
export async function GET() {
  try {
    const supabase = createPublicClient();

    const { data, error } = await supabase
      .from('vehicles')
      .select('id, year, make, model, trim, price')
      .eq('listing_status', 'active')
      .order('sort_order', { ascending: true })
      .limit(50);

    if (error) {
      return NextResponse.json({ error: 'Failed to load inventory' }, { status: 500 });
    }

    const vehicles = (data || []).map((v) => ({
      id: v.id,
      label: `${v.year} ${v.make} ${v.model}${v.trim ? ' ' + v.trim : ''} — $${Number(v.price).toLocaleString()}`,
    }));

    return NextResponse.json({ vehicles });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
