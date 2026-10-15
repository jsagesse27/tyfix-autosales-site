'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Search, Trash2, Camera } from 'lucide-react';
import { timeAgo } from '@/lib/utils';
import type { Lead } from '@/lib/types';
import { SIGNED_VIEW_SECONDS, TRADE_IN_PHOTO_BUCKET, leadPhotoPaths } from '@/lib/trade-in-photos';
import { SELLER_KEYS } from '@/lib/trade-in';

export default function AdminLeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [photosLoading, setPhotosLoading] = useState(false);
  const supabase = createClient();

  // Trade-in photos sit in a private bucket: sign them when a lead opens.
  // Paths that fail to sign are left out rather than blanking the grid.
  useEffect(() => {
    const paths = leadPhotoPaths(selectedLead?.extra_data);
    setPhotoUrls([]);
    if (!paths.length) return;
    let cancelled = false;
    setPhotosLoading(true);
    supabase.storage.from(TRADE_IN_PHOTO_BUCKET).createSignedUrls(paths, SIGNED_VIEW_SECONDS).then(({ data }) => {
      if (cancelled) return;
      setPhotoUrls((data ?? []).filter(e => !e.error && e.signedUrl).map(e => e.signedUrl));
      setPhotosLoading(false);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLead]);

  // Photo files go in the same click as the lead. A storage error never
  // blocks the row delete; it's logged so a leftover folder is visible.
  const removeLeadPhotos = async (gone: Lead[]) => {
    const paths = gone.flatMap(l => leadPhotoPaths(l.extra_data));
    if (!paths.length) return;
    const { error } = await supabase.storage.from(TRADE_IN_PHOTO_BUCKET).remove(paths);
    if (error) console.error('Trade-in photo removal failed:', error.message);
  };

  const loadLeads = async () => {
    setLoading(true);
    
    // First fetch settings to get the pagination cap
    const { data: settingsData } = await supabase.from('site_settings').select('admin_leads_per_page').limit(1).single();
    const limit = settingsData?.admin_leads_per_page || 150;

    const { data } = await supabase
      .from('leads')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
      
    setLeads((data as Lead[]) || []);
    setLoading(false);
  };

  useEffect(() => { loadLeads(); }, []);

  const updateStatus = async (id: string, status: string) => {
    await supabase.from('leads').update({ status }).eq('id', id);
    setLeads(leads.map((l) => l.id === id ? { ...l, status: status as Lead['status'] } : l));
  };

  const deleteSingleLead = async (id: string) => {
    if (!confirm('Delete this lead? This cannot be undone.')) return;
    await removeLeadPhotos(leads.filter(l => l.id === id));
    await supabase.from('leads').delete().eq('id', id);
    setLeads(prev => prev.filter(l => l.id !== id));
    setSelectedIds(prev => { const n = new Set(prev); n.delete(id); return n; });
  };

  const deleteSelected = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`Delete ${selectedIds.size} lead${selectedIds.size > 1 ? 's' : ''}? This cannot be undone.`)) return;
    setDeleting(true);
    const ids = Array.from(selectedIds);
    await removeLeadPhotos(leads.filter(l => selectedIds.has(l.id)));
    await supabase.from('leads').delete().in('id', ids);
    setLeads(prev => prev.filter(l => !selectedIds.has(l.id)));
    setSelectedIds(new Set());
    setDeleting(false);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filtered.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map(l => l.id)));
    }
  };

  const filtered = leads.filter((l) => {
    if (statusFilter !== 'all' && l.status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return `${l.name} ${l.phone} ${l.email} ${l.vehicle_of_interest}`.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
          <input
            type="text"
            placeholder="Search leads..."
            className="input-field pl-9 text-sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="input-field w-auto text-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Status</option>
          <option value="new">New</option>
          <option value="contacted">Contacted</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {/* Leads Table */}
      <div className="admin-card !p-0 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-gray-400">Loading leads...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-gray-400">
            {search || statusFilter !== 'all' ? 'No leads match your filters.' : 'No leads yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm font-sans">
              <thead>
                <tr className="text-left text-xs text-gray-400 uppercase border-b border-gray-100 bg-gray-50/50">
                  <th className="p-4">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-primary rounded cursor-pointer"
                      checked={filtered.length > 0 && selectedIds.size === filtered.length}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th className="p-4 font-bold">Type</th>
                  <th className="p-4 font-bold">Name</th>
                  <th className="p-4 font-bold">Contact</th>
                  <th className="p-4 font-bold">Topic</th>
                  <th className="p-4 font-bold">Status</th>
                  <th className="p-4 font-bold">When</th>
                  <th className="p-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map((lead) => (
                  <tr key={lead.id} className={`hover:bg-slate-50/80 transition-colors group ${selectedIds.has(lead.id) ? 'bg-blue-50/40' : ''}`}>
                    <td className="p-4">
                      <input
                        type="checkbox"
                        className="w-4 h-4 accent-primary rounded cursor-pointer"
                        checked={selectedIds.has(lead.id)}
                        onChange={() => toggleSelect(lead.id)}
                      />
                    </td>
                    <td className="p-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        lead.lead_type === 'trade-in' ? 'bg-amber-100 text-amber-700' :
                        lead.lead_type === 'autoconnect' ? 'bg-red-100 text-red-700' :
                        'bg-slate-100 text-slate-700'
                      }`}>
                        {lead.lead_type}
                      </span>
                      {leadPhotoPaths(lead.extra_data).length > 0 && (
                        <span className="ml-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-black bg-slate-100 text-slate-700" title="Photos attached">
                          <Camera size={12} /> {leadPhotoPaths(lead.extra_data).length}
                        </span>
                      )}
                    </td>
                    <td className="p-4 font-black text-slate-900 group-hover:text-primary transition-colors">{lead.name}</td>
                    <td className="p-4">
                      <div className="flex flex-col gap-0.5">
                        <a href={`tel:${lead.phone}`} className="font-bold text-slate-700 hover:text-primary">{lead.phone}</a>
                        <span className="text-xs text-slate-400">{lead.email}</span>
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="max-w-[240px]">
                        <p className="font-bold text-slate-900 truncate">{lead.vehicle_of_interest}</p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">{lead.message}</p>
                      </div>
                    </td>
                    <td className="p-4">
                      <select
                        className="text-xs font-bold rounded-full px-2 py-1 border border-slate-200 cursor-pointer bg-white"
                        value={lead.status}
                        onChange={(e) => updateStatus(lead.id, e.target.value)}
                      >
                        <option value="new">🔵 New</option>
                        <option value="contacted">✅ Contacted</option>
                        <option value="closed">⬜ Closed</option>
                      </select>
                    </td>
                    <td className="p-4 text-slate-400 whitespace-nowrap">{timeAgo(lead.created_at)}</td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button 
                          onClick={() => setSelectedLead(lead)}
                          className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-primary transition-all active:scale-95"
                        >
                          View Full
                        </button>
                        <button
                          onClick={() => deleteSingleLead(lead.id)}
                          title="Delete lead"
                          className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-gray-400 text-center font-bold uppercase tracking-widest">{filtered.length} lead{filtered.length !== 1 ? 's' : ''} total</p>

      {/* Bulk Delete Floating Bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 bg-slate-900 text-white px-6 py-3 rounded-2xl shadow-2xl border border-slate-700 animate-in slide-in-from-bottom duration-200">
          <span className="text-sm font-bold">{selectedIds.size} lead{selectedIds.size > 1 ? 's' : ''} selected</span>
          <button
            onClick={deleteSelected}
            disabled={deleting}
            className="flex items-center gap-1.5 bg-red-500 hover:bg-red-600 text-white text-sm font-bold px-4 py-2 rounded-xl transition-colors disabled:opacity-60"
          >
            <Trash2 size={14} />
            {deleting ? 'Deleting...' : 'Delete Selected'}
          </button>
          <button
            onClick={() => setSelectedIds(new Set())}
            className="text-slate-400 hover:text-white text-xs font-medium transition-colors"
          >
            Cancel
          </button>
        </div>
      )}
      
      {/* Lead Details Modal */}
      {selectedLead && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setSelectedLead(null)} />
          <div className="relative bg-white rounded-[2.5rem] w-full max-w-2xl overflow-hidden shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-300">
            {/* Modal Header */}
            <div className={`px-8 py-6 text-white ${
              selectedLead.lead_type === 'trade-in' ? 'bg-amber-600' :
              selectedLead.lead_type === 'autoconnect' ? 'bg-red-800' :
              'bg-slate-900'
            }`}>
              <div className="flex justify-between items-start">
                <div>
                  <span className="px-3 py-1 bg-white/20 rounded-full text-[10px] font-black uppercase tracking-widest leading-none">
                    {selectedLead.lead_type} Submission
                  </span>
                  <h3 className="text-3xl font-black mt-2 leading-none">{selectedLead.name}</h3>
                </div>
                <button onClick={() => setSelectedLead(null)} className="p-2 hover:bg-white/10 rounded-full transition-colors font-black text-xl leading-none">×</button>
              </div>
            </div>

            <div className="p-8 max-h-[70vh] overflow-y-auto font-sans">
              {/* Trade-ins from the motivated-seller form (2026-10-13) carry an asking price; older ones don't. */}
              {selectedLead.extra_data?.askingPrice && (() => {
                const x = selectedLead.extra_data as Record<string, any>;
                const offers = x.otherOffers === 'Yes'
                  ? ['Yes', x.otherOfferFrom && `from ${x.otherOfferFrom}`, x.otherOfferAmount && `$${Number(x.otherOfferAmount).toLocaleString('en-US')}`].filter(Boolean).join(', ')
                  : x.otherOffers;
                return (
                  <div className="rounded-3xl bg-amber-50 border border-amber-100 p-6 mb-8">
                    <h4 className="text-[10px] font-black text-amber-500 uppercase tracking-widest mb-2">Seller</h4>
                    <p className="text-3xl font-black text-slate-900 mb-3">${Number(x.askingPrice).toLocaleString('en-US')}</p>
                    <div className="space-y-1 text-sm text-slate-700">
                      <p><span className="font-bold">Reason:</span> {x.reasonForSelling}</p>
                      {x.reasonDetail && <p className="text-slate-600 pl-3">{x.reasonDetail}</p>}
                      <p><span className="font-bold">Timeline:</span> {x.sellTimeline}</p>
                      <p><span className="font-bold">Other offers:</span> {offers}</p>
                    </div>
                  </div>
                );
              })()}
              <div className="grid grid-cols-2 gap-8 mb-8">
                <div>
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Contact Methods</h4>
                  <div className="space-y-3">
                    <p className="flex flex-col"><span className="text-xs font-bold text-slate-500">Phone</span> <span className="font-black text-slate-900">{selectedLead.phone}</span></p>
                    <p className="flex flex-col"><span className="text-xs font-bold text-slate-500">Email</span> <span className="font-bold text-primary">{selectedLead.email}</span></p>
                    {selectedLead.instagram && (
                      <p className="flex flex-col"><span className="text-xs font-bold text-slate-500">Instagram</span> <span className="font-bold text-pink-600">@{selectedLead.instagram.replace('@','')}</span></p>
                    )}
                  </div>
                </div>
                <div>
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Lead Info</h4>
                  <div className="space-y-3">
                    <p className="flex flex-col"><span className="text-xs font-bold text-slate-500">Received</span> <span className="font-bold text-slate-900">{new Date(selectedLead.created_at).toLocaleString()}</span></p>
                    <p className="flex flex-col">
                      <span className="text-xs font-bold text-slate-500">Consent to Contact</span> 
                      <span className={`font-bold ${selectedLead.contact_consent ? 'text-green-600' : 'text-slate-400'}`}>
                        {selectedLead.contact_consent ? '✓ Yes' : 'No'}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              <div className="mb-8 p-6 rounded-3xl bg-slate-50 border border-slate-100">
                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Subject / Message</h4>
                <p className="font-black text-slate-900 text-lg mb-2">{selectedLead.vehicle_of_interest}</p>
                <p className="text-slate-600 whitespace-pre-wrap leading-relaxed">{selectedLead.message}</p>
              </div>

              {leadPhotoPaths(selectedLead.extra_data).length > 0 && (
                <div className="mb-8">
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Photos ({leadPhotoPaths(selectedLead.extra_data).length})</h4>
                  {photosLoading ? (
                    <p className="text-sm text-slate-400">Loading photos…</p>
                  ) : (
                    <>
                      <div className="grid grid-cols-3 gap-2">
                        {photoUrls.map((url, i) => (
                          <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element -- signed URL with a token query string */}
                            <img src={url} alt={`Trade-in photo ${i + 1}`} className="aspect-square w-full object-cover rounded-xl border border-slate-100 hover:opacity-90 transition-opacity" />
                          </a>
                        ))}
                      </div>
                      {photoUrls.length < leadPhotoPaths(selectedLead.extra_data).length && (
                        <p className="text-xs text-slate-400 mt-2">
                          {leadPhotoPaths(selectedLead.extra_data).length - photoUrls.length} photo(s) couldn&apos;t be loaded.
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}

              {selectedLead.timeline && (
                <div className="mb-8 p-6 rounded-3xl bg-red-50 border border-red-100">
                  <h4 className="text-[10px] font-black text-red-400 uppercase tracking-widest mb-1">Buy Timeline</h4>
                  <p className="font-black text-red-900 text-xl uppercase tracking-tight">{selectedLead.timeline}</p>
                </div>
              )}

              {selectedLead.extra_data && (
                <div>
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Detailed Submission Info</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {Object.entries(selectedLead.extra_data).filter(([key, value]) => key !== 'photos' && key !== 'photo_submission' && !(SELLER_KEYS as readonly string[]).includes(key) && value !== null && value !== '').map(([key, value]: [string, any]) => (
                      <div key={key} className="p-3 bg-white border border-slate-100 rounded-xl">
                        <span className="text-[10px] font-bold text-slate-400 uppercase block leading-none mb-1">{key.replace(/([A-Z])/g, ' $1').trim()}</span>
                        <span className="text-sm font-black text-slate-900 uppercase tracking-tight">{Array.isArray(value) ? value.join(', ') : String(value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="p-6 bg-slate-50 border-t border-slate-100 text-center">
              <button 
                onClick={() => setSelectedLead(null)}
                className="btn-primary"
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
