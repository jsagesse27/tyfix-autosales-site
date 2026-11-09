'use client';

import type { ReactNode } from 'react';
import { ACQUISITION_SOURCES, VEHICLE_OWNERS } from '@/lib/constants';

/**
 * The purchase card: what a car cost to get.
 *
 * Mounted twice — on step 1 of adding a car and on the edit page — because at
 * auction the invoice, the title and the repair quote arrive over the days
 * after the car does. One component, so the two screens cannot drift apart
 * the first time a field is added.
 *
 * Owns no state. The parent holds the form and does the save.
 *
 * Trimmed 2026-11-09: title, title status, what's needed, repair estimate,
 * notes and seller's fee are gone from the form (each was filled on under a
 * quarter of 208 sheet rows). The columns stay in the database and on the
 * sheet, and the save never sends them, so values Ty already has are kept.
 */

export type PurchaseFieldValues = {
  stock_number: string;
  /** 'tyfix' | 'suave'. Whose money bought the car. */
  owner: string;
  purchase_date: string;
  acquisition_source: string;
  purchase_price: number;
  extra_fees: number;
};

type Props = {
  form: PurchaseFieldValues;
  onChange: (field: string, value: string | number) => void;
  title?: string;
  hint?: string;
  /** Rendered at the bottom of the card. The edit page puts old values here. */
  children?: ReactNode;
};

export function Money({
  label, value, onChange, hint,
}: { label: string; value: number; onChange: (v: number) => void; hint?: string }) {
  return (
    <div>
      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">{label}</label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
        <input
          className="input-field pl-6"
          type="number"
          min={0}
          value={value || ''}
          onChange={(e) => onChange(parseInt(e.target.value, 10) || 0)}
          placeholder="0"
        />
      </div>
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </div>
  );
}

export default function PurchaseFields({ form, onChange, title = 'The purchase', hint, children }: Props) {
  return (
    <div className="admin-card">
      <h2 className={`text-lg font-bold ${hint ? '' : 'mb-4'}`}>{title}</h2>
      {hint && <p className="mt-1 mb-4 text-sm text-gray-500">{hint}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Whose car?</label>
          <select
            className="input-field"
            value={form.owner}
            onChange={(e) => onChange('owner', e.target.value)}
          >
            {VEHICLE_OWNERS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <p className="mt-1 text-xs text-gray-400">Goes on the sheet too, in the Owner column.</p>
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Date of Purchase</label>
          <input
            className="input-field"
            type="date"
            value={form.purchase_date}
            onChange={(e) => onChange('purchase_date', e.target.value)}
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Acquisition Source</label>
          {/* A datalist, not a select: a new auction house must not need a deploy. */}
          <input
            className="input-field"
            list="acquisition-sources"
            value={form.acquisition_source}
            onChange={(e) => onChange('acquisition_source', e.target.value)}
            placeholder="Nepa"
          />
          <datalist id="acquisition-sources">
            {ACQUISITION_SOURCES.map((s) => <option key={s} value={s} />)}
          </datalist>
        </div>
        <Money
          label="Purchase Price"
          value={form.purchase_price}
          onChange={(v) => onChange('purchase_price', v)}
        />
        <Money
          label="Fees"
          value={form.extra_fees}
          onChange={(v) => onChange('extra_fees', v)}
          hint="Auction, transport, anything on top of the price. Total Into Car adds it on the sheet."
        />
        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Stock #</label>
          <div className="input-field bg-gray-50 font-mono font-bold text-gray-700 select-all">
            {form.stock_number || '—'}
          </div>
          <p className="mt-1 text-xs text-gray-400">Assigned by the system. It keys this car to the intake sheet.</p>
        </div>
      </div>

      {children}
    </div>
  );
}
