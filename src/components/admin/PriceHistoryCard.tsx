'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatPrice } from '@/lib/utils';
import { clearCacheByKey } from '@/app/admin/actions';
import Notices, { type Notice } from './Notices';
import type { PricePoint } from '@/lib/types';

type Row = PricePoint & { id: number };

/**
 * The price changes buyers see on the car page (vehicle_price_history, written
 * by a trigger). Deleting a row is how a typo stops showing as a reduction.
 * Hidden when the car has no history. Remount it (change its key) after a save.
 */
export default function PriceHistoryCard({ vehicleId }: { vehicleId: string }) {
  const supabase = createClient();
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState<Notice[]>([]);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    supabase.from('vehicle_price_history').select('id, old_price, new_price, changed_at')
      .eq('vehicle_id', vehicleId).order('changed_at', { ascending: false })
      .then(({ data }) => setRows((data as Row[]) ?? []));
  }, [vehicleId]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = async (r: Row) => {
    if (!confirm(`Delete the change ${formatPrice(r.old_price)} → ${formatPrice(r.new_price)}? Buyers stop seeing it.`)) return;
    setWorking(true);
    // `.select('id')`: row security blocks a signed-out delete with no error, just 0 rows.
    const { data, error } = await supabase.from('vehicle_price_history').delete().eq('id', r.id).select('id');
    if (error || !data?.length) {
      setStatus([{ tone: 'fail', text: `Not deleted: ${error?.message ?? 'you may be signed out. Refresh and sign in, then try again.'}` }]);
    } else {
      setRows((all) => all.filter((x) => x.id !== r.id));
      await clearCacheByKey('vehicles');
      setStatus([{ tone: 'ok', text: 'Deleted. The site updates within a few minutes.' }]);
    }
    setWorking(false);
  };

  if (!rows.length && !status.length) return null;

  return (
    <div className="admin-card">
      <h2 className="mb-1 text-[15px] font-bold">Price History</h2>
      <p className="mb-4 text-xs text-lot-muted">
        Buyers see these changes while the last one is a drop. Typed a price wrong? Delete both the wrong price and the fix.
      </p>
      <ul className="divide-y divide-lot-hair text-sm">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-2">
            <span className="text-lot-muted">
              {new Date(r.changed_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })}
            </span>
            <span className="tabular whitespace-nowrap">
              <span className="text-lot-muted">{formatPrice(r.old_price)} →</span> <span className="font-bold">{formatPrice(r.new_price)}</span>
            </span>
            <button
              type="button"
              disabled={working}
              onClick={() => remove(r)}
              className="flex h-11 w-11 items-center justify-center text-lot-muted hover:text-lot-ink disabled:opacity-50"
              aria-label={`Delete the change from ${formatPrice(r.old_price)} to ${formatPrice(r.new_price)}`}
              title="Delete this change"
            >
              <X size={16} />
            </button>
          </li>
        ))}
      </ul>
      <Notices lines={status} className="mt-3" />
    </div>
  );
}
