'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Camera, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { timeAgo } from '@/lib/utils';
import { STATUS_LABELS, leadLight, SUBSCRIBER_TYPE, type Light } from '@/lib/lead-rules';
import { TRADE_IN_PHOTO_BUCKET, leadPhotoPaths } from '@/lib/trade-in-photos';
import type { LeadActivity } from '@/lib/types';
import { logLeadActivity, markLeadSeen } from '@/app/admin/leads/actions';
import ContactButtons from './ContactButtons';
import LeadPanel from './LeadPanel';
import { TYPE_LABEL, LIGHT_BG, carLine, followUpText, type InboxLead } from './format';

type Tab = 'all' | 'new' | 'today' | 'overdue' | 'appointment' | 'sold' | 'lost' | 'old' | 'newsletter';

const TABS: { id: Tab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'today', label: 'Due today' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'appointment', label: 'Appointment' },
  { id: 'sold', label: 'Sold' },
  { id: 'lost', label: 'Lost' },
];

const GROUPS: { key: Light | 'old'; label: string; text: string }[] = [
  { key: 'red', label: 'Overdue', text: 'text-light-red' },
  { key: 'yellow', label: 'Due today', text: 'text-[#8a6200]' },
  { key: 'green', label: 'Later', text: 'text-light-green' },
  { key: 'old', label: 'Before new system', text: 'text-lot-muted' },
];

const EMPTY: Record<Tab, string> = {
  all: 'No leads yet.',
  new: 'No new leads.',
  today: 'Nothing due today.',
  overdue: 'No overdue leads. Nice.',
  appointment: 'No leads at the appointment stage.',
  sold: 'No sold leads yet.',
  lost: 'No lost leads.',
  old: 'No leads from before the new system.',
  newsletter: 'No newsletter sign-ups.',
};

const SELECT = '*, vehicle:vehicles(id, year, make, model, stock_number)';

export default function LeadsInbox({ fromNumber, initialLeadId }: { fromNumber: string | null; initialLeadId: string | null }) {
  const supabase = useMemo(() => createClient(), []);
  const [leads, setLeads] = useState<InboxLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [logged, setLogged] = useState<Record<string, LeadActivity[]>>({});
  const [now, setNow] = useState(() => new Date());

  // Lights flip on time, not only on reload.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const patchLead = useCallback(
    (id: string, patch: Partial<InboxLead>) => setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l))),
    [],
  );

  const open = useCallback(
    (lead: InboxLead) => {
      setOpenId(lead.id);
      if (!lead.seen_at) {
        markLeadSeen(lead.id).then((r) => r.ok && r.seen_at && patchLead(lead.id, { seen_at: r.seen_at }));
      }
    },
    [patchLead],
  );

  useEffect(() => {
    let live = true;
    (async () => {
      const { data: settings } = await supabase.from('site_settings').select('admin_leads_per_page').limit(1).single();
      const limit = settings?.admin_leads_per_page || 150;
      let { data, error } = await supabase.from('leads').select(SELECT).order('created_at', { ascending: false }).limit(limit);
      // A lead list without car names beats no list if the join is ever refused.
      if (error) ({ data, error } = await supabase.from('leads').select('*').order('created_at', { ascending: false }).limit(limit));
      if (!live) return;
      if (error) {
        setLoadError('Leads could not be loaded. Reload to try again.');
        setLoading(false);
        return;
      }
      const rows = ((data ?? []) as InboxLead[]).map((l) => ({ ...l, vehicle: l.vehicle ?? null }));
      setLeads(rows);
      setLoading(false);
      const first = initialLeadId && rows.find((l) => l.id === initialLeadId);
      if (first) open(first);
    })();
    return () => {
      live = false;
    };
  }, [supabase, initialLeadId, open]);

  const contact = (lead: InboxLead, kind: 'call' | 'text') => {
    logLeadActivity(lead.id, kind).then((r) => {
      if (r.ok) setLogged((m) => ({ ...m, [lead.id]: [r.activity, ...(m[lead.id] ?? [])] }));
    });
  };

  // Photo files go in the same click as the lead. A storage error never
  // blocks the row delete; it's logged so a leftover folder is visible.
  const removeLeads = async (gone: InboxLead[]) => {
    const paths = gone.flatMap((l) => leadPhotoPaths(l.extra_data));
    if (paths.length) {
      const { error } = await supabase.storage.from(TRADE_IN_PHOTO_BUCKET).remove(paths);
      if (error) console.error('Trade-in photo removal failed:', error.message);
    }
    const ids = gone.map((l) => l.id);
    const { data, error } = await supabase.from('leads').delete().in('id', ids).select('id');
    if (error || (data?.length ?? 0) < ids.length) {
      alert('Some leads were not deleted. Reload to see what is left.');
    }
    const deleted = new Set((data ?? []).map((r) => r.id));
    setLeads((prev) => prev.filter((l) => !deleted.has(l.id)));
    setSelectedIds((prev) => new Set([...prev].filter((id) => !deleted.has(id))));
    if (openId && deleted.has(openId)) setOpenId(null);
  };

  const deleteOne = async (lead: InboxLead) => {
    if (!confirm('Delete this lead? This cannot be undone.')) return;
    await removeLeads([lead]);
  };

  const deleteSelected = async () => {
    if (!selectedIds.size) return;
    if (!confirm(`Delete ${selectedIds.size} lead${selectedIds.size > 1 ? 's' : ''}? This cannot be undone.`)) return;
    setDeleting(true);
    await removeLeads(leads.filter((l) => selectedIds.has(l.id)));
    setDeleting(false);
  };

  const sales = leads.filter((l) => l.lead_type !== SUBSCRIBER_TYPE);
  const lightOf = (l: InboxLead) => leadLight(l, now);
  const counts = {
    new: sales.filter((l) => l.status === 'new').length,
    today: sales.filter((l) => lightOf(l) === 'yellow').length,
    overdue: sales.filter((l) => lightOf(l) === 'red').length,
    old: sales.filter((l) => l.status === 'closed').length,
    newsletter: leads.length - sales.length,
  };

  const inTab = (l: InboxLead) => {
    const sub = l.lead_type === SUBSCRIBER_TYPE;
    if (tab === 'newsletter') return sub;
    if (sub) return false;
    if (tab === 'all') return true;
    if (tab === 'today') return lightOf(l) === 'yellow';
    if (tab === 'overdue') return lightOf(l) === 'red';
    if (tab === 'old') return l.status === 'closed';
    return l.status === tab;
  };
  const q = search.trim().toLowerCase();
  const filtered = leads.filter(
    (l) => inTab(l) && (!q || `${l.name} ${l.phone} ${l.email} ${carLine(l)}`.toLowerCase().includes(q)),
  );

  const byDue = (a: InboxLead, b: InboxLead) =>
    (a.next_follow_up_at ?? '').localeCompare(b.next_follow_up_at ?? '') || b.created_at.localeCompare(a.created_at);
  const groups = GROUPS.map((g) => ({
    ...g,
    rows: filtered
      .filter((l) => (g.key === 'old' ? l.status === 'closed' || lightOf(l) === null : lightOf(l) === g.key))
      .sort(g.key === 'red' || g.key === 'yellow' ? byDue : (a, b) => b.created_at.localeCompare(a.created_at)),
  })).filter((g) => g.rows.length);

  const openLead = leads.find((l) => l.id === openId) ?? null;
  const allShownSelected = filtered.length > 0 && filtered.every((l) => selectedIds.has(l.id));
  const pill = (active: boolean) =>
    `min-h-11 shrink-0 rounded-full px-4 text-sm font-bold border ${
      active ? 'bg-lot-ink text-white border-lot-ink' : 'bg-white text-lot-ink border-lot-hair'
    }`;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Stat strip */}
      <div className="grid grid-cols-3 overflow-hidden rounded-[6px] border border-lot-hair bg-lot-hair gap-px">
        {[
          { label: 'New', value: counts.new, tab: 'new' as Tab, dot: '' },
          { label: 'Due today', value: counts.today, tab: 'today' as Tab, dot: 'bg-light-yellow' },
          { label: 'Overdue', value: counts.overdue, tab: 'overdue' as Tab, dot: 'bg-light-red' },
        ].map((s) => (
          <button key={s.label} type="button" onClick={() => setTab(s.tab)} className="bg-white p-3 text-left">
            <span className="lot-label flex items-center gap-1.5">
              {s.dot && <span className={`h-2 w-2 rounded-full ${s.dot}`} aria-hidden="true" />}
              {s.label}
            </span>
            <span className="tabular block text-[28px] font-bold leading-tight">{loading ? '–' : s.value}</span>
          </button>
        ))}
      </div>

      {/* Tabs */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0" role="tablist" aria-label="Filter leads">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={pill(tab === t.id)}>
            {t.label}
          </button>
        ))}
        {counts.old > 0 && (
          <button type="button" role="tab" aria-selected={tab === 'old'} onClick={() => setTab('old')} className={pill(tab === 'old')}>
            Before new system ({counts.old})
          </button>
        )}
        {counts.newsletter > 0 && (
          <button type="button" role="tab" aria-selected={tab === 'newsletter'} onClick={() => setTab('newsletter')} className={pill(tab === 'newsletter')}>
            Newsletter ({counts.newsletter})
          </button>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-lot-muted" size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search leads"
            placeholder="Search name, phone, car…"
            className="input-field min-h-11 pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {filtered.length > 0 && (
          <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
            <input
              type="checkbox"
              className="h-5 w-5 accent-lot-line"
              checked={allShownSelected}
              onChange={() => setSelectedIds(allShownSelected ? new Set() : new Set(filtered.map((l) => l.id)))}
            />
            All {filtered.length}
          </label>
        )}
      </div>

      {loadError ? (
        <p role="alert" className="admin-card text-center font-bold text-light-red">{loadError}</p>
      ) : loading ? (
        <p className="admin-card text-center text-lot-muted">Loading leads…</p>
      ) : !filtered.length ? (
        <p className="admin-card flex items-center justify-center gap-2 text-lot-muted">
          {tab === 'overdue' && !q && <span className="h-2.5 w-2.5 rounded-full bg-light-green" aria-hidden="true" />}
          {q ? 'No leads match your search.' : EMPTY[tab]}
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.key} aria-label={g.label}>
            <h2 className={`lot-label mb-2 ${g.text}`}>
              {g.label} · {g.rows.length}
            </h2>
            <ul className="space-y-2">
              {g.rows.map((lead) => {
                const light = lightOf(lead);
                const photos = leadPhotoPaths(lead.extra_data).length;
                return (
                  <li key={lead.id} className={`flex items-center gap-2 rounded-[6px] border bg-white p-2 pl-1 ${selectedIds.has(lead.id) ? 'border-lot-line' : 'border-lot-hair'}`}>
                    <label className="flex h-11 w-9 shrink-0 cursor-pointer items-center justify-center">
                      <input
                        type="checkbox"
                        aria-label={`Select ${lead.name}`}
                        className="h-5 w-5 accent-lot-line"
                        checked={selectedIds.has(lead.id)}
                        onChange={() =>
                          setSelectedIds((prev) => {
                            const n = new Set(prev);
                            if (n.has(lead.id)) n.delete(lead.id);
                            else n.add(lead.id);
                            return n;
                          })
                        }
                      />
                    </label>
                    <button type="button" onClick={() => open(lead)} className="flex min-w-0 flex-1 items-start gap-2.5 py-1 text-left">
                      <span
                        className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${light ? LIGHT_BG[light] : 'border-2 border-lot-hair'}`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-x-2">
                          <span className="truncate text-[15px] font-bold">{lead.name}</span>
                          <span className="rounded-full bg-lot-ground px-2 text-[11px] font-bold uppercase tracking-[0.04em] text-lot-muted">
                            {TYPE_LABEL[lead.lead_type] ?? lead.lead_type}
                          </span>
                          {photos > 0 && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-lot-muted">
                              <Camera size={12} aria-hidden="true" /> {photos}
                            </span>
                          )}
                        </span>
                        {carLine(lead) && <span className="block truncate text-sm">{carLine(lead)}</span>}
                        <span className="block text-xs text-lot-muted">
                          {timeAgo(lead.created_at)} · {STATUS_LABELS[lead.status] ?? lead.status} · {followUpText(lead, now)}
                        </span>
                      </span>
                    </button>
                    <ContactButtons phone={lead.phone} fromNumber={fromNumber} onContact={(k) => contact(lead, k)} />
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {/* Bulk delete, above the phone bottom bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] left-0 right-0 z-20 p-3 lg:bottom-0 lg:left-64 lg:px-6">
          <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-[6px] bg-lot-band px-4 py-2 text-white shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
            <span className="flex-1 text-sm font-bold">{selectedIds.size} selected</span>
            <button
              type="button"
              onClick={deleteSelected}
              disabled={deleting}
              className="flex min-h-11 items-center gap-1.5 rounded-[6px] bg-light-red px-4 text-sm font-bold disabled:opacity-60"
            >
              <Trash2 size={14} /> {deleting ? 'Deleting…' : 'Delete'}
            </button>
            <button type="button" onClick={() => setSelectedIds(new Set())} className="min-h-11 px-2 text-sm font-bold text-white/70">
              Cancel
            </button>
          </div>
        </div>
      )}

      {openLead && (
        <LeadPanel
          key={openLead.id}
          lead={openLead}
          fromNumber={fromNumber}
          now={now}
          newActivity={logged[openLead.id] ?? []}
          onClose={() => setOpenId(null)}
          onPatched={(patch) => patchLead(openLead.id, patch)}
          onContact={(k) => contact(openLead, k)}
          onDelete={() => deleteOne(openLead)}
        />
      )}
    </div>
  );
}
