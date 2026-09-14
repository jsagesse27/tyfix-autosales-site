'use client';

import { Money } from '@/components/admin/PurchaseFields';

/**
 * The sale card: what the car sold for, when, and to whom.
 *
 * Shown on the edit page once a car is marked sold. These three are written
 * to the sheet's Sold Price, Sold Date and Sold To columns, and Ty's profit
 * and days-in-inventory formulas compute from them on that row. The app never
 * writes those two computed cells itself.
 *
 * A bill of sale fills these too, fill-only, so a value typed here is never
 * overwritten by the PDF flow. Owns no state; the parent saves.
 */

export type SaleFieldValues = {
  sold_price: number;
  sold_date: string;
  sold_to: string;
};

type Props = {
  form: SaleFieldValues;
  onChange: (field: string, value: string | number) => void;
};

export default function SaleFields({ form, onChange }: Props) {
  return (
    <div className="admin-card">
      <h2 className="text-lg font-bold">The sale</h2>
      <p className="mt-1 mb-4 text-sm text-gray-500">
        Saving writes these to the sheet&apos;s Sold columns, and profit fills in there on its own.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Money label="Sold Price" value={form.sold_price} onChange={(v) => onChange('sold_price', v)} />
        <div>
          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Sold Date</label>
          <input
            className="input-field"
            type="date"
            value={form.sold_date}
            onChange={(e) => onChange('sold_date', e.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Sold To</label>
          <input
            className="input-field"
            value={form.sold_to}
            onChange={(e) => onChange('sold_to', e.target.value)}
            placeholder="Jane Doe 5551234567"
          />
          <p className="mt-1 text-xs text-gray-400">Name and phone, the way the sheet has it.</p>
        </div>
      </div>
    </div>
  );
}
