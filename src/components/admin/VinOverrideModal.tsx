'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { X, CheckCircle2, ArrowRight } from 'lucide-react';
import type { VinDecodeResult } from '@/lib/vpic';

/** The fields from VinDecodeResult that can be overridden on the vehicle form */
const OVERRIDE_FIELDS = [
  { key: 'year', label: 'Year' },
  { key: 'make', label: 'Make' },
  { key: 'model', label: 'Model' },
  { key: 'trim', label: 'Trim' },
  { key: 'body_type', label: 'Body Type' },
  { key: 'transmission', label: 'Transmission' },
  { key: 'engine', label: 'Engine' },
  { key: 'fuel_type', label: 'Fuel Type' },
  { key: 'drivetrain', label: 'Drivetrain' },
  { key: 'cylinders', label: 'Cylinders' },
  { key: 'doors', label: 'Doors' },
] as const;

type FieldKey = (typeof OVERRIDE_FIELDS)[number]['key'];

interface VinOverrideModalProps {
  /** The decoded VIN data (new values) */
  decoded: VinDecodeResult;
  /** The current form values (for showing old → new comparison) */
  currentValues: Record<string, string | number | boolean | null>;
  /** Called with the map of selected fields to apply */
  onApply: (selectedFields: Record<string, string>) => void;
  /** Called when user cancels */
  onCancel: () => void;
}

export default function VinOverrideModal({
  decoded,
  currentValues,
  onApply,
  onCancel,
}: VinOverrideModalProps) {
  // Determine which fields have new values from the decode
  const availableFields = useMemo(() => {
    return OVERRIDE_FIELDS.map((f) => {
      const newVal = (decoded as unknown as Record<string, string>)[f.key] || '';
      const oldVal = String(currentValues[f.key] || '');
      const hasNewValue = !!newVal; // new data exists from NHTSA
      const isSame = oldVal === newVal;
      const oldIsEmpty = !oldVal || oldVal === '0';

      return {
        ...f,
        newVal,
        oldVal,
        hasNewValue,
        isSame,
        oldIsEmpty,
      };
    }).filter((f) => f.hasNewValue); // Only show fields where NHTSA returned data
  }, [decoded, currentValues]);

  // Default selection: auto-check fields where old is empty or different
  const [selected, setSelected] = useState<Set<FieldKey>>(() => {
    const defaults = new Set<FieldKey>();
    availableFields.forEach((f) => {
      if (f.oldIsEmpty || !f.isSame) {
        defaults.add(f.key);
      }
    });
    return defaults;
  });

  const allSelected = availableFields.length > 0 && selected.size === availableFields.length;
  const noneSelected = selected.size === 0;

  const toggleAll = () => {
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(availableFields.map((f) => f.key)));
    }
  };

  const toggle = (key: FieldKey) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleApply = () => {
    const result: Record<string, string> = {};
    availableFields.forEach((f) => {
      if (selected.has(f.key)) {
        result[f.key] = f.newVal;
      }
    });
    onApply(result);
  };

  // Escape closes the sheet, like every other admin sheet.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-50 flex items-end lg:items-center lg:justify-center" role="dialog" aria-modal="true" aria-label="Replace vehicle details?">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={onCancel} />

      <div className="relative flex max-h-[85vh] w-full flex-col overflow-hidden rounded-t-[6px] bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.25)] lg:max-w-lg lg:rounded-[6px]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-lot-hair p-5">
          <div>
            <h3 className="text-[15px] font-bold text-lot-ink">Override Vehicle Information?</h3>
            <p className="mt-0.5 text-sm text-lot-muted">
              This vehicle already has data. Select which fields to update from VIN decode.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center text-lot-muted hover:text-lot-ink"
          >
            <X size={18} />
          </button>
        </div>

        {/* Field List */}
        <div className="flex-1 space-y-1 overflow-y-auto p-5">
          {/* Select All */}
          <label className="mb-3 flex min-h-11 cursor-pointer items-center gap-3 rounded-[6px] border border-lot-hair bg-lot-ground p-3">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleAll}
              className="h-5 w-5 accent-lot-line"
            />
            <span className="text-sm font-bold text-lot-ink">
              {allSelected ? 'Deselect All' : 'Select All'}
            </span>
            <span className="ml-auto text-xs text-lot-muted tabular">
              {selected.size}/{availableFields.length} selected
            </span>
          </label>

          {/* Divider */}
          <div className="my-2 border-t border-lot-hair" />

          {/* Individual fields */}
          {availableFields.map((field) => {
            const isChecked = selected.has(field.key);
            const valueChanged = !field.isSame;

            return (
              <label
                key={field.key}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-[6px] border p-3 ${
                  isChecked ? 'border-lot-hair bg-lot-ground' : 'border-transparent hover:bg-lot-ground'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => toggle(field.key)}
                  className="h-5 w-5 shrink-0 accent-lot-line"
                />
                <div className="min-w-0 flex-1">
                  <p className="lot-label">{field.label}</p>
                  <div className="mt-0.5 flex items-center gap-2">
                    {field.oldIsEmpty ? (
                      <span className="text-xs italic text-lot-muted">empty</span>
                    ) : (
                      <span className={`text-sm ${valueChanged ? 'text-lot-muted line-through' : 'text-lot-ink'}`}>
                        {field.oldVal}
                      </span>
                    )}
                    {valueChanged && (
                      <>
                        <ArrowRight size={12} className="shrink-0 text-lot-muted" />
                        <span className="text-sm font-bold text-lot-ink">{field.newVal}</span>
                      </>
                    )}
                    {field.isSame && (
                      <span className="ml-1 text-xs italic text-lot-muted">(same)</span>
                    )}
                  </div>
                </div>
              </label>
            );
          })}

          {availableFields.length === 0 && (
            <p className="py-6 text-center text-sm text-lot-muted">
              No new data available from VIN decode.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 border-t border-lot-hair bg-white p-5">
          <button type="button" onClick={onCancel} className="btn-admin-outline flex-1 justify-center">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={noneSelected}
            className="btn-admin flex-[2] justify-center disabled:cursor-not-allowed disabled:opacity-40"
          >
            <CheckCircle2 size={16} />
            Apply {selected.size} Field{selected.size !== 1 ? 's' : ''}
          </button>
        </div>
      </div>
    </div>
  );
}
