'use client';

import { Save, ArrowRight, Search } from 'lucide-react';
import { YEARS, MAKES } from '@/lib/constants';
import VinScannerButton from '@/components/admin/VinScannerButton';
import PurchaseFields, { type PurchaseFieldValues } from '@/components/admin/PurchaseFields';
import Notices, { type Notice } from '@/components/admin/Notices';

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

export type AcquisitionFields = PurchaseFieldValues & {
  year: string;
  make: string;
  model: string;
  trim: string;
  mileage: number;
  vin: string;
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
  status: Notice[];
  onContinue: () => void;
  onFinishLater: () => void;
};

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

      <PurchaseFields form={form} onChange={onChange} />

      {status.length > 0 && <Notices lines={status} className="admin-card" />}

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
