'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { formatPrice } from '@/lib/utils';
import { bigJump, type PriceEdit } from '@/lib/bulk-price';

/**
 * The bar for unsaved price changes on the Cars list: typed in a price box or
 * filled by a bulk rule. Review before → after, then Save all or Discard.
 * Saving goes through inventory/price-io.ts. Shown only when no cars are
 * selected, so one fixed bar is on screen at a time.
 */
type Props = {
  edits: PriceEdit[];
  names: Map<string, string>;
  working: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onRemove: (id: string) => void;
};

export default function PriceChangesBar({ edits, names, working, onSave, onDiscard, onRemove }: Props) {
  const [open, setOpen] = useState(false);
  const flagged = edits.filter((e) => bigJump(e.before, e.after)).length;
  const n = edits.length;

  const discard = () => {
    if (confirm(`Discard ${n} unsaved price change${n === 1 ? '' : 's'}?`)) onDiscard();
  };

  return (
    // Fixed, not sticky: it must sit above the phone bottom bar wherever the
    // window is scrolled to, not at the end of the list.
    // lg:left-64 clears the desktop sidebar (w-64 in admin/layout.tsx).
    <div className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] left-0 right-0 lg:bottom-0 lg:left-64 z-20 p-3 lg:px-6 lg:pb-3">
      <div className="admin-card !p-3 shadow-[0_8px_24px_rgba(0,0,0,0.3)] space-y-3 max-w-3xl mx-auto">
        {/* Shown even while collapsed, so a typo is seen before Save all. */}
        {flagged > 0 && (
          <p className="text-xs text-[#8a6200]">{flagged} look{flagged === 1 ? 's' : ''} like a typo. Check before saving.</p>
        )}
        {open && (
          <ul className="max-h-48 overflow-y-auto text-sm divide-y divide-lot-hair">
            {edits.map((e) => (
              <li key={e.id} className="py-1.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate text-lot-ink">{names.get(e.id)}</span>
                  <span className="flex items-center gap-1 tabular whitespace-nowrap font-bold">
                    <span className="text-lot-muted font-normal">{formatPrice(e.before)} →</span> {formatPrice(e.after)}
                    <button
                      type="button"
                      onClick={() => onRemove(e.id)}
                      disabled={working}
                      className="flex h-11 w-11 items-center justify-center text-lot-muted hover:text-lot-ink"
                      aria-label={`Drop the change for ${names.get(e.id)}`}
                    >
                      <X size={16} />
                    </button>
                  </span>
                </div>
                {bigJump(e.before, e.after) && <p className="text-xs text-[#8a6200]">Check this one</p>}
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="tabular text-sm font-bold mr-auto">{n} price change{n === 1 ? '' : 's'}</span>
          <button type="button" onClick={() => setOpen(!open)} className={open ? 'btn-admin !px-3 text-sm' : 'btn-admin-outline !px-3 text-sm'}>
            Review
          </button>
          <button type="button" onClick={discard} disabled={working} className="btn-admin-outline !px-3 text-sm">Discard</button>
          <button type="button" onClick={onSave} disabled={working} className="btn-admin !px-3 text-sm disabled:opacity-50">
            {working ? 'Saving…' : 'Save all'}
          </button>
        </div>
      </div>
    </div>
  );
}
