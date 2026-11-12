'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { FEATURED_LABELS } from '@/lib/constants';
import { formatPrice } from '@/lib/utils';
import { applyPriceChange, type PriceChange } from '@/lib/bulk-price';
import type { Vehicle } from '@/lib/types';
import { clearCacheByKey } from '@/app/admin/actions';

/**
 * The bar that appears when cars are selected on the inventory list.
 *
 * Three jobs: price, status, label. Sold cars are skipped by price and status
 * and named as skipped: a sale needs its own price per car and has its own
 * prompt, and flipping a sold car back to Active would list a car that is gone.
 *
 * Price changes go to the intake sheet through /api/sheet/intake, the same
 * route a single-car save uses, so the sheet's Asking Price follows under the
 * same fill and app-wins rules. Cars with no stock number are left out of that
 * call, because the route has nothing to key their row on.
 */

type Panel = 'price' | 'status' | 'label' | null;

const PRICE_MODES: { value: string; label: string; kind: PriceChange['kind']; sign: 1 | -1 }[] = [
  { value: 'set', label: 'Set to $', kind: 'set', sign: 1 },
  { value: 'down$', label: 'Lower by $', kind: 'add', sign: -1 },
  { value: 'up$', label: 'Raise by $', kind: 'add', sign: 1 },
  { value: 'down%', label: 'Lower by %', kind: 'percent', sign: -1 },
  { value: 'up%', label: 'Raise by %', kind: 'percent', sign: 1 },
];

const NOT_SAVED = 'Not saved: you may be signed out. Refresh and sign in, then try again.';

const name = (v: Vehicle) => `${v.year} ${v.make} ${v.model}${v.stock_number ? ` (${v.stock_number})` : ''}`;

type Props = {
  selected: Vehicle[];
  onClear: () => void;
  /** Called after any write, with the lines to show the operator. */
  onDone: (message: string) => void;
};

export default function BulkEditBar({ selected, onClear, onDone }: Props) {
  const supabase = createClient();
  const [panel, setPanel] = useState<Panel>(null);
  const [mode, setMode] = useState('down$');
  const [amount, setAmount] = useState('');
  const [label, setLabel] = useState('');
  const [working, setWorking] = useState(false);

  const sold = selected.filter((v) => v.listing_status === 'sold');
  const editable = selected.filter((v) => v.listing_status !== 'sold');
  const skippedLine = sold.length
    ? `Skipped ${sold.length} sold car${sold.length === 1 ? '' : 's'}: ${sold.map(name).join(', ')}.`
    : '';

  const pm = PRICE_MODES.find((m) => m.value === mode)!;
  const n = parseFloat(amount);
  const amountOk = amount.trim() !== '' && Number.isFinite(n) && n >= 0;
  const preview = amountOk
    ? editable.map((v) => ({ v, after: applyPriceChange(v.price, { kind: pm.kind, amount: pm.sign * n }) }))
    : [];
  const changes = preview.filter((p) => p.after !== p.v.price);

  const finish = async (lines: string[]) => {
    await clearCacheByKey('vehicles');
    setWorking(false);
    setPanel(null);
    setAmount('');
    onDone(lines.filter(Boolean).join('\n'));
  };

  const applyPrice = async () => {
    setWorking(true);
    const now = new Date().toISOString();
    // One update per car: each car's new price is different. `.select('id')`
    // because row security blocks a signed-out write with no error, just 0 rows.
    const results = await Promise.all(changes.map(({ v, after }) =>
      supabase.from('vehicles').update({ price: after, updated_at: now }).eq('id', v.id).select('id')
        .then(({ data, error }) => ({ v, error: error?.message ?? (data?.length ? null : NOT_SAVED) }))));
    const failed = results.filter((r) => r.error);
    const saved = results.filter((r) => !r.error).map((r) => r.v);
    const lines = [
      saved.length ? `✅ New price saved on ${saved.length} car${saved.length === 1 ? '' : 's'}.` : '',
      ...failed.map((r) => `❌ ${name(r.v)}: ${r.error}`),
      skippedLine ? `⚠️ ${skippedLine}` : '',
    ];

    const toSheet = saved.filter((v) => v.stock_number);
    const noStock = saved.filter((v) => !v.stock_number);
    if (noStock.length) lines.push(`⚠️ Not on the sheet (no stock number): ${noStock.map(name).join(', ')}.`);
    if (toSheet.length) {
      try {
        const res = await fetch('/api/sheet/intake', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ vehicleIds: toSheet.map((v) => v.id) }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not write to the intake sheet.');
        const updated: { cells: number }[] = data.updated ?? [];
        const appended: unknown[] = data.appended ?? [];
        const synced = updated.filter((u) => u.cells > 0).length;
        const matched = updated.length - synced;
        lines.push(`Intake sheet: ${synced} synced, ${matched} already matched${
          appended.length ? `, ${appended.length} added as new rows` : ''}.`);
        for (const sk of (data.skipped ?? []) as { stockNumber: string; reason: string }[]) {
          lines.push(`⚠️ ${sk.stockNumber || 'a vehicle'}: ${sk.reason}`);
        }
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Could not write to the intake sheet.';
        lines.push(`❌ Prices are saved, but the intake sheet was not updated: ${reason}`);
      }
    }
    await finish(lines);
  };

  const applyStatus = async (status: 'active' | 'hidden') => {
    if (!editable.length) return finish([`⚠️ ${skippedLine}`]);
    setWorking(true);
    const { data, error } = await supabase.from('vehicles')
      .update({ listing_status: status, updated_at: new Date().toISOString() })
      .in('id', editable.map((v) => v.id))
      .select('id');
    const n = data?.length ?? 0;
    await finish([
      error ? `❌ Status not changed: ${error.message}`
        : `${n === editable.length ? '✅' : '⚠️'} ${n} of ${editable.length} car${editable.length === 1 ? '' : 's'} set to ${status === 'active' ? 'Active' : 'Hidden'}.${n < editable.length ? ` ${NOT_SAVED}` : ''}`,
      skippedLine ? `⚠️ ${skippedLine}` : '',
    ]);
  };

  const applyLabel = async () => {
    setWorking(true);
    const { data, error } = await supabase.from('vehicles')
      .update({ featured_label: label || null, updated_at: new Date().toISOString() })
      .in('id', selected.map((v) => v.id))
      .select('id');
    const n = data?.length ?? 0;
    await finish([
      error ? `❌ Label not changed: ${error.message}`
        : `${n === selected.length ? '✅' : '⚠️'} ${label ? `Label "${label}"` : 'Label removed'} on ${n} of ${selected.length} car${selected.length === 1 ? '' : 's'}.${n < selected.length ? ` ${NOT_SAVED}` : ''}`,
    ]);
  };

  const tab = (p: Exclude<Panel, null>, text: string) => (
    <button
      type="button"
      onClick={() => setPanel(panel === p ? null : p)}
      className={panel === p ? 'btn-admin !py-2 !px-3 text-sm' : 'btn-admin-outline !py-2 !px-3 text-sm'}
    >
      {text}
    </button>
  );

  return (
    // Fixed, not sticky: <main> has overflow-y-auto but the window does the
    // scrolling, so sticky would pin to main and sit below the last row.
    // lg:left-64 clears the desktop sidebar (w-64 in admin/layout.tsx).
    <div className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] left-0 right-0 lg:bottom-0 lg:left-64 z-20 p-3 lg:px-6 lg:pb-3">
      <div className="admin-card !p-3 shadow-lg border border-gray-200 space-y-3 max-w-3xl mx-auto">
        {panel === 'price' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <select className="input-field w-auto text-sm" value={mode} onChange={(e) => setMode(e.target.value)}>
                {PRICE_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
              <input
                className="input-field text-sm"
                type="number"
                inputMode="decimal"
                min={0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={pm.kind === 'percent' ? '10' : '200'}
                autoFocus
              />
            </div>
            {preview.length > 0 && (
              <ul className="max-h-48 overflow-y-auto text-sm divide-y divide-gray-50">
                {preview.map(({ v, after }) => (
                  <li key={v.id} className="flex justify-between gap-3 py-1.5">
                    <span className="truncate text-gray-700">{name(v)}</span>
                    <span className="whitespace-nowrap font-bold">
                      <span className="text-gray-400 font-normal">{formatPrice(v.price)} →</span> {formatPrice(after)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {skippedLine && <p className="text-xs text-amber-700">{skippedLine}</p>}
            <button
              type="button"
              onClick={applyPrice}
              disabled={working || changes.length === 0}
              className="btn-admin w-full justify-center disabled:opacity-50"
            >
              {working ? 'Saving…' : `Change ${changes.length} price${changes.length === 1 ? '' : 's'}`}
            </button>
          </div>
        )}

        {panel === 'status' && (
          <div className="space-y-2">
            {skippedLine && <p className="text-xs text-amber-700">{skippedLine}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={working} onClick={() => applyStatus('active')} className="btn-admin-outline justify-center">✅ Active</button>
              <button type="button" disabled={working} onClick={() => applyStatus('hidden')} className="btn-admin-outline justify-center">⬜ Hidden</button>
            </div>
          </div>
        )}

        {panel === 'label' && (
          <div className="flex gap-2">
            <select className="input-field text-sm" value={label} onChange={(e) => setLabel(e.target.value)}>
              {FEATURED_LABELS.map((l) => <option key={l} value={l}>{l || 'No label'}</option>)}
            </select>
            <button type="button" disabled={working} onClick={applyLabel} className="btn-admin whitespace-nowrap">Apply</button>
          </div>
        )}

        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-bold mr-auto">{selected.length} selected</span>
          {tab('price', 'Price')}
          {tab('status', 'Status')}
          {tab('label', 'Label')}
          <button type="button" onClick={onClear} disabled={working} className="p-2 text-gray-400 hover:text-gray-900" title="Clear selection">
            <X size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
