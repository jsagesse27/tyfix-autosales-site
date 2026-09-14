'use client';

import { ACQUISITION_SOURCES, TITLE_STATUSES, VEHICLE_OWNERS } from '@/lib/constants';

/**
 * The purchase card: what a car cost to get.
 *
 * Mounted twice — on step 1 of adding a car and on the edit page — because at
 * auction the invoice, the title and the repair quote arrive over the days
 * after the car does. One component, so the two screens cannot drift apart
 * the first time a field is added.
 *
 * Owns no state. The parent holds the form and does the save.
 */

export type PurchaseFieldValues = {
  stock_number: string;
  /** 'tyfix' | 'suave'. Whose money bought the car. */
  owner: string;
  purchase_date: string;
  acquisition_source: string;
  purchase_price: number;
  /** '' unknown | 'yes' | 'no'. Unknown is not the same as No. */
  title_on_hand: string;
  title_status: string;
  whats_needed: string;
  repair_cost_est: number;
  extra_fees: number;
  sellers_fee: number;
  intake_notes: string;
};

type Props = {
  form: PurchaseFieldValues;
  onChange: (field: string, value: string | number) => void;
  title?: string;
  hint?: string;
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

export default function PurchaseFields({ form, onChange, title = 'The purchase', hint }: Props) {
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
        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Stock #</label>
          <div className="input-field bg-gray-50 font-mono font-bold text-gray-700 select-all">
            {form.stock_number || '—'}
          </div>
          <p className="mt-1 text-xs text-gray-400">Assigned by the system. It keys this car to the intake sheet.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Title On Hand?</label>
          <select
            className="input-field"
            value={form.title_on_hand}
            onChange={(e) => onChange('title_on_hand', e.target.value)}
          >
            <option value="">Not known yet</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Title Status</label>
          <select
            className="input-field"
            value={form.title_status}
            onChange={(e) => onChange('title_status', e.target.value)}
          >
            <option value="">—</option>
            {TITLE_STATUSES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">What&apos;s Needed</label>
          <input
            className="input-field"
            value={form.whats_needed}
            onChange={(e) => onChange('whats_needed', e.target.value)}
            placeholder="brakes, front bumper"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
        <Money
          label="Repair Cost (Est.)"
          value={form.repair_cost_est}
          onChange={(v) => onChange('repair_cost_est', v)}
        />
        <Money label="Extra Fees" value={form.extra_fees} onChange={(v) => onChange('extra_fees', v)} />
        <Money
          label="Seller's Fee / Carwash / Gas"
          value={form.sellers_fee}
          onChange={(v) => onChange('sellers_fee', v)}
        />
        <div className="flex items-end">
          <p className="text-xs text-gray-400 pb-2">
            Total into car is a formula on the sheet — it adds these up itself.
          </p>
        </div>
      </div>

      <div className="mt-4">
        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Notes</label>
        <textarea
          className="input-field h-20 resize-none"
          value={form.intake_notes}
          onChange={(e) => onChange('intake_notes', e.target.value)}
          placeholder="Anything worth remembering about this buy."
        />
      </div>
    </div>
  );
}
