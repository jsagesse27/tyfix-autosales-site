'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { LEAD_STATUSES, STATUS_LABELS, leadLight, type LeadStatus } from '@/lib/lead-rules';
import { SIGNED_VIEW_SECONDS, TRADE_IN_PHOTO_BUCKET, leadPhotoPaths } from '@/lib/trade-in-photos';
import { SELLER_KEYS } from '@/lib/trade-in';
import type { LeadActivity } from '@/lib/types';
import { setLeadStatus, logLeadActivity, setFollowUp } from '@/app/admin/leads/actions';
import ContactButtons from './ContactButtons';
import { TYPE_LABEL, LIGHT_BG, carLine, followUpText, fmtWhen, type InboxLead } from './format';

const PATH: LeadStatus[] = LEAD_STATUSES.filter((s) => s !== 'lost');

const KIND_LABEL: Record<LeadActivity['kind'], string> = {
  call: 'Called',
  text: 'Texted',
  note: 'Note',
  status: 'Status',
};

/** `datetime-local` value in the browser's own zone (Ty's phone is in New York). */
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function LeadPanel({
  lead,
  fromNumber,
  now,
  newActivity,
  onClose,
  onPatched,
  onContact,
  onDelete,
}: {
  lead: InboxLead;
  fromNumber: string | null;
  now: Date;
  /** Activity logged outside the panel (Call/Text on the list) while it is open. */
  newActivity: LeadActivity[];
  onClose: () => void;
  onPatched: (patch: Partial<InboxLead>) => void;
  onContact: (kind: 'call' | 'text') => void;
  onDelete: () => void;
}) {
  const supabase = createClient();
  const [activity, setActivity] = useState<{ id: string; rows: LeadActivity[] } | null>(null);
  const [photos, setPhotos] = useState<{ id: string; urls: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [lostOpen, setLostOpen] = useState(false);
  const [lostReason, setLostReason] = useState('');
  const [followUpDraft, setFollowUpDraft] = useState<string | null>(null);

  const photoPaths = leadPhotoPaths(lead.extra_data);

  useEffect(() => {
    let live = true;
    supabase
      .from('lead_activity')
      .select('*')
      .eq('lead_id', lead.id)
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => live && setActivity({ id: lead.id, rows: (data as LeadActivity[]) ?? [] }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload per lead only
  }, [lead.id]);

  // Trade-in photos sit in a private bucket: sign them when a lead opens.
  // Paths that fail to sign are left out rather than blanking the grid.
  useEffect(() => {
    const paths = leadPhotoPaths(lead.extra_data);
    if (!paths.length) return;
    let live = true;
    supabase.storage
      .from(TRADE_IN_PHOTO_BUCKET)
      .createSignedUrls(paths, SIGNED_VIEW_SECONDS)
      .then(({ data }) => {
        if (live) setPhotos({ id: lead.id, urls: (data ?? []).filter((e) => !e.error && e.signedUrl).map((e) => e.signedUrl) });
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sign per lead only
  }, [lead.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const loaded = activity?.id === lead.id ? activity.rows : null;
  const rows = loaded ? [...newActivity.filter((a) => !loaded.some((r) => r.id === a.id)), ...loaded] : null;
  const addRow = (row: LeadActivity | null) =>
    row && setActivity((a) => (a && a.id === lead.id ? { ...a, rows: [row, ...a.rows] } : a));

  const changeStatus = async (status: LeadStatus, reason?: string) => {
    setBusy(true);
    setError('');
    const r = await setLeadStatus(lead.id, status, { lostReason: reason });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    const { activity: row, ...patch } = r;
    onPatched({
      status: patch.status,
      next_follow_up_at: patch.next_follow_up_at,
      lost_reason: patch.lost_reason,
      seen_at: patch.seen_at,
    });
    addRow(row);
    setLostOpen(false);
    setLostReason('');
    setFollowUpDraft(null);
  };

  const saveFollowUp = async (value: string | null) => {
    setBusy(true);
    setError('');
    const r = await setFollowUp(lead.id, value ? new Date(value).toISOString() : null);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onPatched({ next_follow_up_at: r.next_follow_up_at });
    setFollowUpDraft(null);
  };

  const addNote = async () => {
    setBusy(true);
    setError('');
    const r = await logLeadActivity(lead.id, 'note', note);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    addRow(r.activity);
    setNote('');
  };

  const light = leadLight(lead, now);
  const currentIndex = PATH.indexOf(lead.status as LeadStatus);
  const x = (lead.extra_data ?? {}) as Record<string, unknown>;
  const offers =
    x.otherOffers === 'Yes'
      ? ['Yes', x.otherOfferFrom && `from ${x.otherOfferFrom}`, x.otherOfferAmount && `$${Number(x.otherOfferAmount).toLocaleString('en-US')}`]
          .filter(Boolean)
          .join(', ')
      : String(x.otherOffers ?? '');
  const shownPhotos = photos?.id === lead.id ? photos.urls : null;

  return (
    <div className="fixed inset-0 z-40 flex items-end lg:items-stretch lg:justify-end" role="dialog" aria-modal="true" aria-label={`Lead: ${lead.name}`}>
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative flex h-[92vh] w-full flex-col overflow-hidden rounded-t-[6px] bg-lot-ground shadow-[0_-8px_24px_rgba(0,0,0,0.25)] lg:h-full lg:w-[460px] lg:rounded-none lg:shadow-[-8px_0_24px_rgba(0,0,0,0.2)]">
        {/* Sign band */}
        <div className="lot-band lot-band-top px-4 pb-4 pt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-white/70">
                {TYPE_LABEL[lead.lead_type] ?? lead.lead_type} · {STATUS_LABELS[lead.status] ?? lead.status}
              </p>
              <h2 className="truncate text-2xl font-bold tracking-tight">{lead.name}</h2>
              <p className="mt-0.5 flex items-center gap-2 text-sm text-white/80">
                {light && <span className={`inline-block h-2.5 w-2.5 rounded-full ${LIGHT_BG[light]}`} aria-hidden="true" />}
                {followUpText(lead, now)}
              </p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close lead" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] text-white/80 hover:text-white">
              <X size={22} />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {error && (
            <p role="alert" className="rounded-[6px] border border-light-red bg-white p-3 text-sm font-bold text-light-red">
              {error}
            </p>
          )}

          <ContactButtons phone={lead.phone} fromNumber={fromNumber} onContact={onContact} size="lg" />

          {/* Status path */}
          {lead.lead_type !== 'subscriber' && (
            <section className="admin-card !p-4">
              <p className="lot-label mb-3">Status</p>
              {lead.status === 'closed' && (
                <p className="mb-3 text-sm text-lot-muted">Handled before the new system. Tap a stop to move it onto the path.</p>
              )}
              <div className="relative">
                <div className="absolute left-[10%] right-[10%] top-[13px] h-1.5 bg-lot-ink" aria-hidden="true" />
                <ol className="relative grid grid-cols-5">
                  {PATH.map((s, i) => {
                    const current = lead.status === s;
                    const passed = currentIndex > i;
                    return (
                      <li key={s}>
                        <button
                          type="button"
                          disabled={busy || current}
                          onClick={() => changeStatus(s)}
                          aria-current={current ? 'step' : undefined}
                          className="flex min-h-14 w-full flex-col items-center gap-1 disabled:cursor-default"
                        >
                          <span
                            className={`h-8 w-8 rounded-full border-4 border-lot-ink ${current ? 'bg-lot-line' : passed ? 'bg-lot-ink' : 'bg-white'}`}
                            aria-hidden="true"
                          />
                          <span className={`max-w-full hyphens-auto px-0.5 text-center text-[11px] font-bold leading-tight ${current ? 'text-lot-line' : 'text-lot-ink'}`}>{STATUS_LABELS[s]}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>

              {lead.status === 'lost' ? (
                <p className="mt-3 text-sm">
                  <span className="font-bold">Lost:</span> {lead.lost_reason}
                </p>
              ) : lostOpen ? (
                <div className="mt-3 space-y-2">
                  <label className="lot-label block" htmlFor="lost-reason">Why was it lost?</label>
                  <input
                    id="lost-reason"
                    className="input-field"
                    value={lostReason}
                    onChange={(e) => setLostReason(e.target.value)}
                    placeholder="Bought elsewhere, no answer after 3 tries…"
                    maxLength={2000}
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <button type="button" className="btn-admin" disabled={busy || !lostReason.trim()} onClick={() => changeStatus('lost', lostReason)}>
                      {busy ? 'Saving…' : 'Mark lost'}
                    </button>
                    <button type="button" className="btn-admin-outline" onClick={() => setLostOpen(false)}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" className="mt-3 min-h-11 text-sm font-bold text-lot-muted underline" onClick={() => setLostOpen(true)}>
                  Mark as lost…
                </button>
              )}
            </section>
          )}

          {/* Next follow-up */}
          {lead.lead_type !== 'subscriber' && lead.status !== 'closed' && (
            <section className="admin-card !p-4">
              <p className="lot-label mb-1">Next follow-up</p>
              <p className="mb-2 font-bold">{followUpText(lead, now)}</p>
              {followUpDraft === null ? (
                <div className="flex gap-2">
                  <button type="button" className="btn-admin-outline" onClick={() => setFollowUpDraft(toLocalInput(lead.next_follow_up_at))}>
                    Change date
                  </button>
                  {lead.next_follow_up_at && (
                    <button type="button" className="btn-admin-outline" disabled={busy} onClick={() => saveFollowUp(null)}>
                      Clear
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <input
                    type="datetime-local"
                    aria-label="Next follow-up"
                    className="input-field w-auto flex-1"
                    value={followUpDraft}
                    onChange={(e) => setFollowUpDraft(e.target.value)}
                  />
                  <button type="button" className="btn-admin" disabled={busy || !followUpDraft} onClick={() => saveFollowUp(followUpDraft)}>
                    Save
                  </button>
                  <button type="button" className="btn-admin-outline" onClick={() => setFollowUpDraft(null)}>
                    Cancel
                  </button>
                </div>
              )}
            </section>
          )}

          {/* The car and the message */}
          <section className="admin-card !p-4">
            <p className="lot-label mb-1">About</p>
            {lead.vehicle ? (
              <Link href={`/admin/inventory/${lead.vehicle.id}`} className="font-bold text-lot-line underline">
                {carLine(lead)}
              </Link>
            ) : (
              <p className="font-bold">{lead.vehicle_of_interest || 'No car named'}</p>
            )}
            {lead.message && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{lead.message}</p>}
            {lead.timeline && (
              <p className="mt-2 text-sm">
                <span className="font-bold">Buy timeline:</span> {lead.timeline}
              </p>
            )}
          </section>

          {/* Trade-ins from the motivated-seller form (2026-10-13) carry an asking price; older ones don't. */}
          {x.askingPrice ? (
            <section className="admin-card !p-4">
              <p className="lot-label mb-1">Seller</p>
              <p className="tabular text-2xl font-bold">${Number(x.askingPrice).toLocaleString('en-US')}</p>
              <div className="mt-2 space-y-1 text-sm">
                <p><span className="font-bold">Reason:</span> {String(x.reasonForSelling ?? '')}</p>
                {x.reasonDetail ? <p className="pl-3 text-lot-muted">{String(x.reasonDetail)}</p> : null}
                <p><span className="font-bold">Timeline:</span> {String(x.sellTimeline ?? '')}</p>
                <p><span className="font-bold">Other offers:</span> {offers}</p>
              </div>
            </section>
          ) : null}

          {photoPaths.length > 0 && (
            <section className="admin-card !p-4">
              <p className="lot-label mb-2">Photos ({photoPaths.length})</p>
              {!shownPhotos ? (
                <p className="text-sm text-lot-muted">Loading photos…</p>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {shownPhotos.map((url, i) => (
                      <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element -- signed URL with a token query string */}
                        <img src={url} alt={`Trade-in photo ${i + 1}`} className="aspect-square w-full rounded-[6px] border border-lot-hair object-cover" />
                      </a>
                    ))}
                  </div>
                  {shownPhotos.length < photoPaths.length && (
                    <p className="mt-2 text-xs text-lot-muted">{photoPaths.length - shownPhotos.length} photo(s) couldn&apos;t be loaded.</p>
                  )}
                </>
              )}
            </section>
          )}

          {/* Notes and activity */}
          <section className="admin-card !p-4">
            <p className="lot-label mb-2">Activity</p>
            <div className="mb-3 flex gap-2">
              <textarea
                aria-label="Add a note"
                className="input-field min-h-11 flex-1"
                rows={2}
                maxLength={2000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add a note…"
              />
              <button type="button" className="btn-admin self-start" disabled={busy || !note.trim()} onClick={addNote}>
                Add
              </button>
            </div>
            {!rows ? (
              <p className="text-sm text-lot-muted">Loading activity…</p>
            ) : rows.length === 0 ? (
              <p className="text-sm text-lot-muted">Nothing logged yet.</p>
            ) : (
              <ol className="space-y-2">
                {rows.map((a) => (
                  <li key={a.id} className="border-l-4 border-lot-ink pl-3 text-sm">
                    <span className="font-bold">{KIND_LABEL[a.kind]}</span>
                    {a.body ? <span className="whitespace-pre-wrap"> · {a.body}</span> : null}
                    <span className="block text-xs text-lot-muted">{fmtWhen(a.created_at)}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* Contact details */}
          <section className="admin-card !p-4 text-sm">
            <p className="lot-label mb-2">Contact</p>
            <p><span className="font-bold">Phone:</span> {lead.phone || 'none'}</p>
            <p><span className="font-bold">Email:</span> {lead.email || 'none'}</p>
            {lead.instagram && <p><span className="font-bold">Instagram:</span> @{lead.instagram.replace('@', '')}</p>}
            <p><span className="font-bold">Consent to contact:</span> {lead.contact_consent ? 'Yes' : 'No'}</p>
            <p><span className="font-bold">Came in:</span> {fmtWhen(lead.created_at)}</p>
          </section>

          {lead.extra_data && (
            <section className="admin-card !p-4">
              <p className="lot-label mb-2">Submission details</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {Object.entries(lead.extra_data as Record<string, unknown>)
                  .filter(
                    ([key, value]) =>
                      key !== 'photos' &&
                      key !== 'photo_submission' &&
                      !(SELLER_KEYS as readonly string[]).includes(key) &&
                      value !== null &&
                      value !== '',
                  )
                  .map(([key, value]) => (
                    <div key={key} className="rounded-[6px] border border-lot-hair bg-white p-2">
                      <span className="lot-label block">{key.replace(/([A-Z])/g, ' $1').trim()}</span>
                      <span className="text-sm font-bold">{Array.isArray(value) ? value.join(', ') : String(value)}</span>
                    </div>
                  ))}
              </div>
            </section>
          )}

          <button type="button" onClick={onDelete} className="flex min-h-11 items-center gap-2 text-sm font-bold text-light-red">
            <Trash2 size={16} /> Delete lead
          </button>
        </div>
      </div>
    </div>
  );
}
