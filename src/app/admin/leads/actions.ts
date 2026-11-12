'use server';

import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth-guard';
import { isLeadStatus, nextFollowUp, STATUS_LABELS, type AnyLeadStatus, type LeadStatus } from '@/lib/lead-rules';
import { nyLocalToUtc } from '@/lib/ny-time';
import type { LeadActivity } from '@/lib/types';

type Fail = { ok: false; error: string };
type LeadPatch = {
  status: AnyLeadStatus;
  next_follow_up_at: string | null;
  lost_reason: string | null;
  seen_at: string | null;
};

const NOT_SAVED = 'Not saved: the lead was not found or you are signed out. Reload and try again.';
const MAX_BODY = 2000;

async function session() {
  const user = await requireAdmin();
  if (!user) return null;
  return { supabase: await createClient() };
}

const isUuid = (v: unknown): v is string =>
  typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** The lead's live appointment (pending or confirmed) as a UTC instant, if one parses. */
async function appointmentAt(supabase: Awaited<ReturnType<typeof createClient>>, leadId: string) {
  const { data } = await supabase
    .from('appointments')
    .select('preferred_date, preferred_time')
    .eq('lead_id', leadId)
    .in('status', ['pending', 'confirmed'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  try {
    return nyLocalToUtc(data.preferred_date, data.preferred_time);
  } catch {
    return null;
  }
}

export async function setLeadStatus(
  id: string,
  status: string,
  opts: { lostReason?: string } = {},
): Promise<({ ok: true } & LeadPatch & { activity: LeadActivity | null }) | Fail> {
  const s = await session();
  if (!s) return { ok: false, error: 'Signed out. Sign in again.' };
  if (!isUuid(id)) return { ok: false, error: 'Unknown lead.' };
  if (!isLeadStatus(status)) return { ok: false, error: 'Unknown status.' };
  const reason = (opts.lostReason ?? '').trim().slice(0, MAX_BODY);
  if (status === 'lost' && !reason) return { ok: false, error: 'Say why the lead was lost.' };

  const { supabase } = s;
  const { data: before } = await supabase.from('leads').select('status, seen_at').eq('id', id).maybeSingle();
  if (!before) return { ok: false, error: NOT_SAVED };

  const now = new Date();
  const next = nextFollowUp(status as LeadStatus, {
    now,
    appointmentAt: status === 'appointment' ? await appointmentAt(supabase, id) : null,
  });
  const patch: LeadPatch = {
    status: status as LeadStatus,
    next_follow_up_at: next?.toISOString() ?? null,
    lost_reason: status === 'lost' ? reason : null,
    // Leaving `new` counts as opened, so the 15-minute escalation stands down.
    seen_at: before.seen_at ?? now.toISOString(),
  };

  // .select() so a write that row security silently blocks reads as a failure.
  const { data: saved, error } = await supabase.from('leads').update(patch).eq('id', id).select('id');
  if (error || !saved?.length) return { ok: false, error: NOT_SAVED };

  const from = STATUS_LABELS[before.status as AnyLeadStatus] ?? before.status;
  const { data: activity } = await supabase
    .from('lead_activity')
    .insert({ lead_id: id, kind: 'status', body: `${from} → ${STATUS_LABELS[patch.status]}${reason ? ` · ${reason}` : ''}` })
    .select('*')
    .single();

  return { ok: true, ...patch, activity: (activity as LeadActivity) ?? null };
}

export async function logLeadActivity(
  id: string,
  kind: 'call' | 'text' | 'note',
  body?: string,
): Promise<{ ok: true; activity: LeadActivity } | Fail> {
  const s = await session();
  if (!s) return { ok: false, error: 'Signed out. Sign in again.' };
  if (!isUuid(id)) return { ok: false, error: 'Unknown lead.' };
  if (!['call', 'text', 'note'].includes(kind)) return { ok: false, error: 'Unknown activity.' };
  const text = (body ?? '').trim().slice(0, MAX_BODY);
  if (kind === 'note' && !text) return { ok: false, error: 'The note is empty.' };

  const { data, error } = await s.supabase
    .from('lead_activity')
    .insert({ lead_id: id, kind, body: text || null })
    .select('*')
    .single();
  if (error || !data) return { ok: false, error: NOT_SAVED };
  return { ok: true, activity: data as LeadActivity };
}

export async function setFollowUp(
  id: string,
  at: string | null,
): Promise<{ ok: true; next_follow_up_at: string | null } | Fail> {
  const s = await session();
  if (!s) return { ok: false, error: 'Signed out. Sign in again.' };
  if (!isUuid(id)) return { ok: false, error: 'Unknown lead.' };
  let value: string | null = null;
  if (at !== null) {
    const d = new Date(at);
    if (Number.isNaN(d.getTime())) return { ok: false, error: 'That date did not read as a date.' };
    value = d.toISOString();
  }
  const { data, error } = await s.supabase
    .from('leads')
    .update({ next_follow_up_at: value })
    .eq('id', id)
    .select('id');
  if (error || !data?.length) return { ok: false, error: NOT_SAVED };
  return { ok: true, next_follow_up_at: value };
}

/** Opening a lead's profile counts as seen. Only the first open is recorded. */
export async function markLeadSeen(id: string): Promise<{ ok: boolean; seen_at?: string }> {
  const s = await session();
  if (!s || !isUuid(id)) return { ok: false };
  const seen_at = new Date().toISOString();
  const { error } = await s.supabase.from('leads').update({ seen_at }).eq('id', id).is('seen_at', null);
  return error ? { ok: false } : { ok: true, seen_at };
}
