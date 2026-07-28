import { createAdminClient } from '@/lib/supabase/admin';
import { NextResponse } from 'next/server';

/**
 * GET /api/appointments/slots?date=2026-05-25
 * Returns booked time slots for a given date.
 * Only returns times — never PII (no names, phones, emails).
 *
 * Uses the admin client because `appointments` is no longer anon-readable.
 * This route is the public interface to that data, and it selects one column.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date');

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: 'Invalid date format. Use YYYY-MM-DD.' }, { status: 400 });
    }

    const supabase = createAdminClient();

    const { data, error } = await supabase
      .from('appointments')
      .select('preferred_time')
      .eq('preferred_date', date)
      .neq('status', 'cancelled');

    if (error) {
      return NextResponse.json({ error: 'Failed to load slots' }, { status: 500 });
    }

    const booked_times = (data || []).map((row) => row.preferred_time);

    return NextResponse.json({ booked_times });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
