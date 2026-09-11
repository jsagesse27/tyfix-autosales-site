'use client';

import { Save, ArrowRight, Search } from 'lucide-react';
import { YEARS, MAKES, ACQUISITION_SOURCES, TITLE_STATUSES } from '@/lib/constants';
import VinScannerButton from '@/components/admin/VinScannerButton';

/**
 * Step 1 of adding a car: what it cost to get it.
 *
 * A car enters the business when Ty BUYS it, not when it goes on the site. He
 * used to record that by typing a row into his intake sheet, which is why every
 * automation built on that data ended at a person with a keyboard. This screen
 * is that row.
 *
 * It owns no saving. The parent holds the form state and does the insert, so
 * there is one save path for a vehicle rather than two that can drift.
 *
 * Money is entered as plain dollars. Total Into Car and profit are absent on
 * purpose — they are formulas on the sheet, and the app must never assert a
 * computed number Ty could disagree with.
 */

export type AcquisitionFields = {
  year: string;
  make: string;
  model: string;
  trim: string;
  mileage: number;
  vin: string;
  stock_number: string;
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
  form: AcquisitionFields;
  onChange: (field: string, value: string | number) => void;
  onDecodeVin: () => void;
  onScanVin: (vin: string, confidence: string) => void;
  vinLoading: boolean;
  vinError: string;
  vinSuccess: string;
  saving: boolean;
  status: string;
  onContinue: () => void;
  onFinishLater: () => void;
};

function Money({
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

export default function AcquisitionStep({
  form, onChange, onDecodeVin, onScanVin,
  vinLoading, vinError, vinSuccess, saving, status,
  onContinue, onFinishLater,
}: Props) {
  const ready = form.model.trim() !== '';

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="admin-card">
        <h2 className="text-lg font-bold">Step 1 — Acquisition</h2>
        <p className="mt-1 text-sm text-gray-500">
          What this car cost to get. Saving writes the row on the intake sheet, so
          nobody has to type it there.
        </p>

        {/* VIN first: one decode fills year, make and model below it. */}
        <div className="mt-5">
          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">VIN</label>
          <div className="flex gap-2">
            <input
              className="input-field flex-1 uppercase font-mono"
              value={form.vin}
              onChange={(e) => onChange('vin', e.target.value.toUpperCase())}
              placeholder="1HGBH41JXMN109186"
              maxLength={17}
            />
            <VinScannerButton onScan={onScanVin} />
            <button
              type="button"
              onClick={onDecodeVin}
              disabled={vinLoading || form.vin.length < 11}
              className="btn-primary py-2 px-4 text-sm disabled:opacity-50 flex items-center gap-2"
            >
              <Search size={14} /> {vinLoading ? 'Decoding…' : 'Decode'}
            </button>
          </div>
          {vinError && <p className="mt-1 text-xs text-red-600">{vinError}</p>}
          {vinSuccess && <p className="mt-1 text-xs text-green-700">{vinSuccess}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Year *</label>
            <select className="input-field" value={form.year} onChange={(e) => onChange('year', e.target.value)}>
              {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Make *</label>
            <select className="input-field" value={form.make} onChange={(e) => onChange('make', e.target.value)}>
              {MAKES.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Model *</label>
            <input
              className="input-field"
              value={form.model}
              onChange={(e) => onChange('model', e.target.value)}
              placeholder="Accord"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Mileage</label>
            <input
              className="input-field"
              type="number"
              value={form.mileage || ''}
              onChange={(e) => onChange('mileage', parseInt(e.target.value, 10) || 0)}
              placeholder="188000"
            />
            <p className="mt-1 text-xs text-gray-400">Written to the sheet as 188k.</p>
          </div>
        </div>
      </div>

      <div className="admin-card">
        <h2 className="text-lg font-bold mb-4">The purchase</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
            <input
              className="input-field font-mono"
              value={form.stock_number}
              onChange={(e) => onChange('stock_number', e.target.value.toUpperCase())}
              placeholder="TF-084"
            />
            <p className="mt-1 text-xs text-gray-400">Suggested next. Change it if you need to.</p>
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

      {status && (
        <div className="admin-card text-sm whitespace-pre-line">{status}</div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 sm:justify-end">
        <button
          type="button"
          onClick={onFinishLater}
          disabled={saving || !ready}
          className="btn-admin-outline flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Save size={16} /> {saving ? 'Saving…' : 'Save and finish later'}
        </button>
        <button
          type="button"
          onClick={onContinue}
          disabled={saving || !ready}
          className="btn-admin flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Continue to listing'} <ArrowRight size={16} />
        </button>
      </div>
      {!ready && (
        <p className="text-right text-xs text-gray-400">A model is needed before this can be saved.</p>
      )}
    </div>
  );
}
