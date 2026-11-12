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
