import { createClient } from '@/lib/supabase/server';
import { getLedger } from '@/lib/ledger';
import { nyDateKey } from '@/lib/ny-time';
import { toFacts, type OwnerFilter } from '@/lib/ledger-rules';
import HomeDashboard, { type HomeCar, type HomeLead, type HomeAppointment, type HomeVehicle } from '@/components/admin/home/HomeDashboard';

export const dynamic = 'force-dynamic';

export default async function AdminHome() {
  const supabase = await createClient();
  const now = new Date();
  const todayKey = nyDateKey(now);

  const [ledger, leadsRes, apptRes, vehiclesRes, userRes, settingsRes] = await Promise.all([
    getLedger().catch((e: unknown) => {
      console.error('Ledger read failed:', e instanceof Error ? e.message : 'unknown error');
      return null;
    }),
    supabase
      .from('leads')
      .select('id, name, status, lead_type, next_follow_up_at, created_at, vehicle_of_interest')
      .order('created_at', { ascending: false })
      .limit(500),
    supabase
      .from('appointments')
      .select('id, name, preferred_time, vehicle_interest, status')
      .eq('preferred_date', todayKey)
      .in('status', ['pending', 'confirmed']),
    supabase.from('vehicles').select('id, stock_number, year, make, model, listing_status, price, photos:vehicle_photos(id)'),
    supabase.auth.getUser(),
    supabase.from('business_settings').select('monthly_bar').eq('id', 1).maybeSingle(),
  ]);

  // An empty list here silently marks every car "not on site" and hides To list, so say so.
  if (vehiclesRes.error) console.error('Home vehicles read failed:', vehiclesRes.error.message);

  const userId = userRes.data.user?.id;
  const { data: prefs } = userId
    ? await supabase.from('admin_preferences').select('layout, owner_filter').eq('user_id', userId).maybeSingle()
    : { data: null };

  // Buyer names and phones (Sold To) and the raw source never leave the server.
  const cars: HomeCar[] | null = ledger ? ledger.cars.map(toFacts) : null;

  return (
    <HomeDashboard
      cars={cars}
      readAt={ledger?.readAt ?? null}
      fromSnapshot={ledger?.source === 'snapshot'}
      leads={leadsRes.error ? null : ((leadsRes.data ?? []) as HomeLead[])}
      appointments={(apptRes.data ?? []) as HomeAppointment[]}
      vehicles={(vehiclesRes.data ?? []) as HomeVehicle[]}
      layout={Array.isArray(prefs?.layout) ? (prefs.layout as string[]) : []}
      owner={(prefs?.owner_filter as OwnerFilter) ?? 'Ty'}
      todayKey={todayKey}
      nowIso={now.toISOString()}
      monthlyBar={settingsRes.data?.monthly_bar ?? null}
    />
  );
}
