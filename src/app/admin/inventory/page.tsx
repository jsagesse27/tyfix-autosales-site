'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Link from 'next/link';
import { Plus, Search, Eye, Pencil, Trash2, Copy, FileText, X } from 'lucide-react';
import { formatPrice, formatMileage, getOptimizedImageUrl } from '@/lib/utils';
import type { Vehicle } from '@/lib/types';
import BillOfSaleModal from '@/components/admin/BillOfSaleModal';
import { Money } from '@/components/admin/PurchaseFields';
import BulkEditBar from '@/components/admin/BulkEditBar';
import PriceChangesBar from '@/components/admin/PriceChangesBar';
import { pendingChanges, type PriceEdit } from '@/lib/bulk-price';
import { savePrices, undoPrices } from './price-io';
import { writeToIntakeSheet } from './vehicle-io';
import Notices, { type Notice } from '@/components/admin/Notices';
import { clearCacheByKey } from '../actions';
import { needsListing } from '@/lib/listing';

/** Bought but not ready for the site: hidden, and missing a price or photos. */

export default function AdminInventoryPage() {
  const router = useRouter();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedVehicleForBill, setSelectedVehicleForBill] = useState<Vehicle | null>(null);
  // Marking a car sold from this list, outside the bill of sale.
  const [soldPrompt, setSoldPrompt] = useState<Vehicle | null>(null);
  const [soldPrice, setSoldPrice] = useState(0);
  const [markingSold, setMarkingSold] = useState(false);
  const [sheetStatus, setSheetStatus] = useState<Notice[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // Unsaved prices (car id → dollars), typed in the list or filled by a bulk rule.
  // Kept across filter and search changes; the review lists every one.
  const [pending, setPending] = useState<Record<string, number>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingPrices, setSavingPrices] = useState(false);
  // The last saved batch, for Undo. Page state only: gone on the next save or on leaving.
  const [lastBatch, setLastBatch] = useState<PriceEdit[] | null>(null);

  const supabase = createClient();

  const loadVehicles = async () => {
    setLoading(true);
    
    // First fetch settings to get the pagination cap
    const { data: settingsData } = await supabase.from('site_settings').select('admin_inventory_per_page').limit(1).single();
    const limit = settingsData?.admin_inventory_per_page || 200;

    const query = supabase
      .from('vehicles')
      .select('*, photos:vehicle_photos(id, public_url, sort_order)')
      .order('created_at', { ascending: false })
      .limit(limit);
      
    const { data } = await query;
    setVehicles((data as Vehicle[]) || []);
    setLoading(false);
  };

  useEffect(() => { loadVehicles(); }, []);
  // A selection only means something against the list it was made on.
  useEffect(() => { setSelectedIds(new Set()); }, [statusFilter, search]);

  // Escape closes the sold prompt, except mid-write (the scrim and X are disabled then too).
  useEffect(() => {
    if (!soldPrompt || markingSold) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSoldPrompt(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [soldPrompt, markingSold]);

  const toListCount = vehicles.filter(needsListing).length;

  const filtered = vehicles.filter((v) => {
    if (statusFilter === 'to-list') {
      if (!needsListing(v)) return false;
    } else if (statusFilter !== 'all' && v.listing_status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      const match = `${v.year} ${v.make} ${v.model} ${v.vin || ''} ${v.stock_number || ''}`.toLowerCase();
      if (!match.includes(q)) return false;
    }
    return true;
  });

  const selected = filtered.filter((v) => selectedIds.has(v.id));
  const allSelected = filtered.length > 0 && selected.length === filtered.length;
  const toggle = (id: string) => setSelectedIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const toggleAll = () => setSelectedIds(allSelected ? new Set() : new Set(filtered.map((v) => v.id)));

  const names = new Map(vehicles.map((v) => [v.id, `${v.year} ${v.make} ${v.model}${v.stock_number ? ` (${v.stock_number})` : ''}`]));
  const stockOf = new Map(vehicles.map((v) => [v.id, v.stock_number]));
  const edits = pendingChanges(vehicles, pending);

  /** Enter or blur: keep a whole, non-negative price; an empty box drops the change. */
  const commitPrice = (id: string, raw: string) => {
    const n = Math.round(Number(raw));
    setPending((prev) => {
      const next = { ...prev };
      if (raw.trim() === '' || !Number.isFinite(n) || n < 0) delete next[id]; else next[id] = n;
      return next;
    });
    setEditingId(null);
  };

  const saveAllPrices = async () => {
    setSavingPrices(true);
    const { lines, saved } = await savePrices(supabase, edits, names, stockOf);
    setSheetStatus(lines);
    setLastBatch(saved.length ? saved : null);
    // Failed ones stay pending for a retry.
    setPending((prev) => {
      const next = { ...prev };
      for (const e of saved) delete next[e.id];
      return next;
    });
    setSavingPrices(false);
    loadVehicles();
  };

  const undoLastBatch = async () => {
    if (!lastBatch) return;
    setSavingPrices(true);
    setSheetStatus(await undoPrices(supabase, lastBatch, names, stockOf));
    setLastBatch(null);
    setSavingPrices(false);
    loadVehicles();
  };

  const updateStatus = async (v: Vehicle, status: string) => {
    // .select() so a write row security blocks (no error, zero rows) is caught too.
    const { data, error } = await supabase.from('vehicles').update({ listing_status: status, updated_at: new Date().toISOString() }).eq('id', v.id).select('id');
    if (error || !data?.length) {
      alert('Not saved. Reload and try again.');
      return;
    }
    await clearCacheByKey('vehicles');
    // Into or out of repair: the sheet's What's Needed carries the marker, so it follows.
    if (status === 'in_repair' || v.listing_status === 'in_repair') {
      setLastBatch(null);
      setSheetStatus((await writeToIntakeSheet([v.id])).lines);
    }
    loadVehicles();
  };

  /**
   * Sold goes through a prompt: without it this dropdown was the one way a
   * sale never reached Ty's sheet. The bill of sale and the edit page already
   * write it. The select stays on the old value until a choice is made, so
   * closing the prompt is the cancel.
   */
  const onStatusChange = (v: Vehicle, status: string) => {
    if (status !== 'sold' || v.listing_status === 'sold') return updateStatus(v, status);
    setSheetStatus([]);
    setLastBatch(null); // the card is about this sale now; Undo would revert prices
    setSoldPrice(v.sold_price ?? 0);
    setSoldPrompt(v);
  };

  const markSoldOnSheet = async (v: Vehicle) => {
    setMarkingSold(true);
    const label = `${v.year} ${v.make} ${v.model}`;
    const { data: saved, error: saveError } = await supabase.from('vehicles').update({
      listing_status: 'sold',
      sold_price: soldPrice,
      // Fill-only, like the bill of sale: a date already set is the real one.
      sold_date: v.sold_date ?? new Date().toISOString().slice(0, 10),
      updated_at: new Date().toISOString(),
    }).eq('id', v.id).select('id');
    // Never report a sale (or write the sheet) for a save that did not happen.
    if (saveError || !saved?.length) {
      setSheetStatus([{ tone: 'fail', text: `Not saved: ${label} is still unsold. Reload and sign in again if this repeats.` }]);
      setMarkingSold(false);
      setSoldPrompt(null); // the status line sits behind the prompt's overlay
      return;
    }
    await clearCacheByKey('vehicles');
    try {
      const res = await fetch('/api/sheet/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vehicleIds: [v.id] }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not write to the intake sheet.');
      const up = (data.updated ?? [])[0];
      const lines: Notice[] = [
        ...(up ? [{ tone: 'ok' as const, text: `${label} marked sold on the intake sheet, row ${up.row}.` }] : []),
        ...(data.skipped ?? []).map((sk: { reason: string }): Notice => ({ tone: 'warn', text: `${label}: ${sk.reason}` })),
      ];
      setSheetStatus(lines);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Could not write to the intake sheet.';
      setSheetStatus([{ tone: 'fail', text: `${label} is marked sold, but the intake sheet was not updated: ${reason}` }]);
    }
    setMarkingSold(false);
    setSoldPrompt(null);
    loadVehicles();
  };

  const duplicateVehicle = async (vehicle: Vehicle) => {
    const { id, created_at, updated_at, photos, ...rest } = vehicle;
    const { data } = await supabase.from('vehicles').insert({ ...rest, stock_number: null, vin: null, listing_status: 'hidden' }).select().single();
    await clearCacheByKey('vehicles');
    if (data) {
      router.push(`/admin/inventory/${data.id}`);
    } else {
      loadVehicles(); // fallback
    }
  };

  const deleteVehicle = async (id: string) => {
    if (!confirm('Are you sure you want to permanently delete this vehicle?')) return;
    await supabase.from('vehicles').delete().eq('id', id);
    await clearCacheByKey('vehicles');
    loadVehicles();
  };

  const pill = (active: boolean) =>
    `min-h-11 shrink-0 rounded-full px-4 text-sm font-bold border ${
      active ? 'bg-lot-ink text-white border-lot-ink' : 'bg-white text-lot-ink border-lot-hair'
    }`;
  const FILTERS = [
    { id: 'all', label: 'All' },
    { id: 'active', label: 'Active' },
    { id: 'hidden', label: 'Hidden' },
    { id: 'sold', label: 'Sold' },
    { id: 'in_repair', label: 'In repair' },
  ];
  const action = 'flex h-11 w-11 items-center justify-center rounded-[6px] text-lot-muted hover:bg-lot-ground hover:text-lot-ink';

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div className="relative flex-1 w-full max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-lot-muted" size={16} aria-hidden="true" />
            <input
              type="text"
              placeholder="Search cars, VIN or stock #"
              aria-label="Search cars"
              className="input-field pl-9 text-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex gap-2 whitespace-nowrap">
            <Link href="/admin/inventory/batch" className="btn-admin-outline">
              <Plus size={16} /> Batch Add
            </Link>
            <Link href="/admin/inventory/new" className="btn-admin">
              <Plus size={16} /> Add Vehicle
            </Link>
          </div>
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0" role="tablist" aria-label="Filter cars">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" role="tab" aria-selected={statusFilter === f.id} onClick={() => setStatusFilter(f.id)} className={pill(statusFilter === f.id)}>
              {f.label}
            </button>
          ))}
          <button type="button" role="tab" aria-selected={statusFilter === 'to-list'} onClick={() => setStatusFilter('to-list')} className={`${pill(statusFilter === 'to-list')} flex items-center gap-1.5`}>
            {toListCount > 0 && <span className="h-2 w-2 rounded-full bg-light-yellow" aria-hidden="true" />}
            To list <span className="tabular">({toListCount})</span>
          </button>
        </div>
      </div>

      {sheetStatus.length > 0 && (
        <div className="admin-card flex items-start justify-between gap-3">
          <Notices lines={sheetStatus} className="flex-1" />
          {lastBatch && (
            <button type="button" onClick={undoLastBatch} disabled={savingPrices} className="btn-admin-outline min-h-11 shrink-0 text-sm">
              Undo
            </button>
          )}
          <button type="button" onClick={() => { setSheetStatus([]); setLastBatch(null); }} aria-label="Dismiss" className="flex h-11 w-11 shrink-0 items-center justify-center text-lot-muted hover:text-lot-ink">
            <X size={16} />
          </button>
        </div>
      )}

      {statusFilter === 'to-list' && (
        <p className="text-sm text-lot-muted -mt-3">Bought cars still hidden from the site because they have no asking price or no photos.</p>
      )}

      {/* Car list: one flat panel; hairline rows on phone, a table from md up. */}
      <div className="admin-card !p-0 overflow-hidden">
        {!loading && filtered.length > 0 && (
          <label className="flex min-h-11 items-center gap-3 px-4 py-3 border-b border-lot-hair text-sm text-lot-muted cursor-pointer select-none">
            <input type="checkbox" className="w-4 h-4 accent-lot-line" checked={allSelected} onChange={toggleAll} />
            Select all {filtered.length} shown
          </label>
        )}
        {loading ? (
          <p role="status" className="p-12 text-center text-lot-muted">Loading cars…</p>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-lot-muted">
            {search || statusFilter !== 'all' ? 'No cars match these filters.' : 'No cars yet.'}
          </div>
        ) : (
          <div className="overflow-hidden md:overflow-visible">
            <table className="w-full text-sm block md:table">
              <thead className="hidden md:table-header-group">
                <tr className="border-b border-lot-hair text-left">
                  <th className="lot-label p-3">Vehicle</th>
                  <th className="lot-label p-3">Price</th>
                  <th className="lot-label p-3">Mileage</th>
                  <th className="lot-label p-3">Status</th>
                  <th className="lot-label p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="block md:table-row-group divide-y divide-lot-hair">
                {filtered.map((v) => {
                  const car = `${v.year} ${v.make} ${v.model}`;
                  return (
                  <tr key={v.id} className="block md:table-row p-4 md:p-0 md:hover:bg-lot-ground">
                    <td className="block md:table-cell p-0 md:p-3 pb-3 md:pb-0 mb-3 md:mb-0 border-b border-lot-hair md:border-0">
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          className="w-5 h-5 md:w-4 md:h-4 shrink-0 accent-lot-line"
                          checked={selectedIds.has(v.id)}
                          onChange={() => toggle(v.id)}
                          aria-label={`Select ${car}`}
                        />
                        {v.photos && v.photos.length > 0 ? (
                          <img src={getOptimizedImageUrl(v.photos.sort((a, b) => a.sort_order - b.sort_order)[0].public_url)} alt="" className="w-14 h-10 rounded-[6px] object-cover" />
                        ) : (
                          <div className="w-14 h-10 rounded-[6px] border border-lot-hair bg-lot-ground flex items-center justify-center text-lot-muted text-[10px]">No photo</div>
                        )}
                        <div>
                          <p className="font-bold text-lot-ink">{car}</p>
                          {v.stock_number && <p className="text-xs text-lot-muted">Stock #{v.stock_number}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="flex md:table-cell items-center justify-between p-1 md:p-3 font-bold text-lot-ink tabular">
                      <span className="md:hidden lot-label">Price</span>
                      {v.listing_status === 'sold' ? (
                        formatPrice(v.price)
                      ) : editingId === v.id ? (
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          autoFocus
                          defaultValue={pending[v.id] ?? v.price}
                          className="input-field !w-28 !py-2 min-h-11 tabular"
                          aria-label={`New price for ${car}`}
                          onBlur={(e) => commitPrice(v.id, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur();
                            // Escape restores what the box opened with, then commits that: no change.
                            if (e.key === 'Escape') { e.currentTarget.value = String(pending[v.id] ?? v.price); e.currentTarget.blur(); }
                          }}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEditingId(v.id)}
                          className="flex min-h-11 items-center gap-2 rounded-[6px] px-2 -mx-2 hover:bg-lot-ground tabular"
                          aria-label={`Edit price for ${car}, now ${formatPrice(v.price)}`}
                        >
                          {v.id in pending && pending[v.id] !== v.price ? (
                            <>
                              <span className="font-normal text-lot-muted line-through">{formatPrice(v.price)}</span>
                              {formatPrice(pending[v.id])}
                            </>
                          ) : formatPrice(v.price)}
                        </button>
                      )}
                    </td>
                    <td className="flex md:table-cell items-center justify-between p-1 md:p-3 text-lot-ink tabular">
                      <span className="md:hidden lot-label">Mileage</span>
                      {formatMileage(v.mileage)} mi
                    </td>
                    <td className="flex md:table-cell items-center justify-between p-1 md:p-3">
                      <span className="md:hidden lot-label">Status</span>
                      <select
                        className="input-field !w-auto !py-2 min-h-11 text-sm font-bold cursor-pointer"
                        value={v.listing_status}
                        onChange={(e) => onStatusChange(v, e.target.value)}
                        aria-label={`Status for ${car}`}
                      >
                        <option value="active">Active</option>
                        <option value="hidden">Hidden</option>
                        <option value="in_repair">In repair</option>
                        <option value="sold">Sold</option>
                      </select>
                    </td>
                    <td className="flex md:table-cell items-center justify-between md:justify-end p-1 md:p-3 border-t border-lot-hair md:border-0 mt-3 md:mt-0 pt-3 md:pt-3">
                      <span className="md:hidden lot-label">Actions</span>
                      <div className="flex items-center justify-end gap-0">
                        <Link href={`/vehicles/${v.id}`} target="_blank" className={action} title="View on site" aria-label={`View ${car} on site`}>
                          <Eye size={16} />
                        </Link>
                        <Link href={`/admin/inventory/${v.id}`} className={action} title="Edit" aria-label={`Edit ${car}`}>
                          <Pencil size={16} />
                        </Link>
                        <button type="button" onClick={() => duplicateVehicle(v)} className={action} title="Duplicate" aria-label={`Duplicate ${car}`}>
                          <Copy size={16} />
                        </button>
                        <button type="button" onClick={() => deleteVehicle(v.id)} className={action} title="Delete" aria-label={`Delete ${car}`}>
                          <Trash2 size={16} />
                        </button>
                        <button type="button" onClick={() => setSelectedVehicleForBill(v)} className={action} title="Generate Bill of Sale" aria-label={`Bill of sale for ${car}`}>
                          <FileText size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* One fixed bar at a time: the selection bar while cars are ticked, else the unsaved prices. */}
      {selected.length > 0 ? (
        <BulkEditBar
          selected={selected}
          onClear={() => setSelectedIds(new Set())}
          onDone={(lines) => { setSheetStatus(lines); setLastBatch(null); setSelectedIds(new Set()); loadVehicles(); }}
          onFill={(prices) => setPending((prev) => ({ ...prev, ...prices }))}
        />
      ) : edits.length > 0 && (
        <PriceChangesBar
          edits={edits}
          names={names}
          working={savingPrices}
          onSave={saveAllPrices}
          onDiscard={() => setPending({})}
          onRemove={(id) => setPending((prev) => { const next = { ...prev }; delete next[id]; return next; })}
        />
      )}

      {/* Room under the last row so a fixed bar never covers it. */}
      <p className={`text-xs text-lot-muted tabular text-center ${selected.length > 0 || edits.length > 0 ? 'pb-72' : ''}`}>{filtered.length} car{filtered.length !== 1 ? 's' : ''}</p>

      {soldPrompt && (
        <div className="fixed inset-0 z-40 flex items-end lg:items-center lg:justify-center" role="dialog" aria-modal="true" aria-label="Mark sold">
          <button type="button" aria-label="Close" disabled={markingSold} className="absolute inset-0 bg-black/40" onClick={() => setSoldPrompt(null)} />
          <div className="relative w-full space-y-4 rounded-t-[6px] bg-white p-4 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.25)] lg:max-w-md lg:rounded-[6px]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold">Mark sold on the sheet too?</h2>
                <p className="text-sm text-lot-muted">
                  {soldPrompt.year} {soldPrompt.make} {soldPrompt.model}
                  {soldPrompt.stock_number ? ` · Stock #${soldPrompt.stock_number}` : ''}
                </p>
              </div>
              <button type="button" onClick={() => setSoldPrompt(null)} disabled={markingSold} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center text-lot-muted">
                <X size={20} />
              </button>
            </div>
            <Money label="Sold Price" value={soldPrice} onChange={setSoldPrice} hint="Goes into the sheet's Sold Price column. Profit fills in there on its own." />
            <div className="flex flex-col gap-2">
              <button
                onClick={() => markSoldOnSheet(soldPrompt)}
                disabled={markingSold || soldPrice <= 0}
                className="btn-admin justify-center"
              >
                {markingSold ? 'Writing to the sheet...' : 'Yes, mark it sold on the sheet'}
              </button>
              <button
                onClick={() => { updateStatus(soldPrompt, 'sold'); setSoldPrompt(null); }}
                disabled={markingSold}
                className="btn-admin-outline justify-center"
              >
                No, only change the status here
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedVehicleForBill && (
        <BillOfSaleModal
          vehicle={selectedVehicleForBill}
          onClose={() => setSelectedVehicleForBill(null)}
          onSuccess={() => {
            loadVehicles(); // Reload to capture status changes
          }}
        />
      )}
    </div>
  );
}
