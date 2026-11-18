'use server';

import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth-guard';
import { WIDGET_IDS, type WidgetId } from '@/components/admin/home/widget-ids';

const OWNERS = ['Ty', 'Suave', 'all'] as const;

/** Save this admin's Home: widget order and owner filter. Unknown widget ids are dropped. */
export async function saveHomePrefs(layout: string[], owner: string): Promise<{ ok: boolean }> {
  const user = await requireAdmin();
  if (!user) return { ok: false };
  if (!(OWNERS as readonly string[]).includes(owner) || !Array.isArray(layout)) return { ok: false };
  const clean = [...new Set(layout)].filter((id): id is WidgetId => (WIDGET_IDS as readonly string[]).includes(id));
  const supabase = await createClient();
  const { error } = await supabase
    .from('admin_preferences')
    .upsert({ user_id: user.id, layout: clean, owner_filter: owner, updated_at: new Date().toISOString() });
  return { ok: !error };
}

/** Whole dollars, empty allowed; anything else is refused. */
function dollars(v: unknown): number | null | undefined {
  if (v === null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[$,\s]/g, ''));
  return Number.isInteger(n) && n >= 0 && n <= 10_000_000 ? n : undefined;
}

/** Ty's monthly bar (rent plus payroll) and per-car profit floor, shared by both admins. Watchtower and the Monday brief read them. */
export async function saveBusinessSettings(monthlyBar: unknown, profitFloor: unknown): Promise<{ ok: boolean; error?: string }> {
  const user = await requireAdmin();
  if (!user) return { ok: false, error: 'Sign in again.' };
  const bar = dollars(monthlyBar);
  const floor = dollars(profitFloor);
  if (bar === undefined || floor === undefined) return { ok: false, error: 'Use whole dollars, or leave it empty.' };
  const supabase = await createClient();
  // .select() so a write row security silently blocks reads as a failure.
  const { data, error } = await supabase
    .from('business_settings')
    .update({ monthly_bar: bar, profit_floor: floor, updated_at: new Date().toISOString() })
    .eq('id', 1)
    .select('id');
  return error || !data?.length ? { ok: false, error: 'Not saved. Try again.' } : { ok: true };
}
