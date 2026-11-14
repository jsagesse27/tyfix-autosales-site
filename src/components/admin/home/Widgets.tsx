'use client';

import Link from 'next/link';
import { soldIn, summarizeSales, daysOnLot, type OwnerFilter, type PeriodRange } from '@/lib/ledger-rules';
import { LEGACY_STATUS, SUBSCRIBER_TYPE } from '@/lib/lead-rules';
import { nyDateKey } from '@/lib/ny-time';
import { usd } from './money';
import { carName, type HomeCar, type HomeLead, type HomeVehicle } from './home-types';
import type { WidgetId } from './widget-ids';

type Props = {
  cars: HomeCar[] | null;
  owner: OwnerFilter;
  range: PeriodRange;
  leads: HomeLead[] | null;
  vehicles: HomeVehicle[];
  todayKey: string;
  monthlyBar: number | null;
};

const SHEET_DOWN = <p className="text-sm text-lot-muted">Sheet unreachable, try again shortly.</p>;

export default function Widget({ id, ...p }: Props & { id: WidgetId }) {
  switch (id) {
    case 'sources':
      return <Sources {...p} />;
    case 'flips':
      return <Flips {...p} />;
    case 'unlisted':
      return <Unlisted {...p} />;
    case 'days':
      return <Days {...p} />;
    case 'funnel':
      return <Funnel {...p} />;
    case 'bar':
      return <MonthlyBar {...p} />;
  }
}

function Sources({ cars, owner, range }: Props) {
  if (!cars) return SHEET_DOWN;
  const sold = soldIn(cars, owner, range.from, range.to);
  if (!sold.length) return <p className="text-sm text-lot-muted">No sales in {range.label}.</p>;
  // Sources arrive already folded into their groups (canon.ts), so group on the name as is.
  const groups = new Map<string, typeof sold>();
  for (const c of sold) groups.set(c.source ?? '(none)', [...(groups.get(c.source ?? '(none)') ?? []), c]);
  const rows = [...groups].map(([name, list]) => ({ name, ...summarizeSales(list) })).sort((a, b) => b.profit - a.profit);
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="lot-label text-left">
          <th className="py-1 font-bold">Source</th>
          <th className="py-1 text-right font-bold">Cars</th>
          <th className="py-1 text-right font-bold">Profit</th>
          <th className="py-1 text-right font-bold">Avg days</th>
        </tr>
      </thead>
      <tbody className="tabular">
        {rows.map((r) => (
          <tr key={r.name} className="border-t border-lot-hair">
            <td className="py-2 font-bold">{r.name}</td>
            <td className="py-2 text-right">{r.sold}</td>
            <td className="py-2 text-right">
              {usd(r.profit)}
              {r.missingProfit > 0 && <span className="block text-[11px] text-lot-muted">{r.missingProfit} without figure</span>}
            </td>
            <td className="py-2 text-right">{r.avgDaysHeld === null ? '–' : Math.round(r.avgDaysHeld)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Flips({ cars, owner }: Props) {
  if (!cars) return SHEET_DOWN;
  const recent = soldIn(cars, owner)
    .sort((a, b) => b.soldDate!.localeCompare(a.soldDate!))
    .slice(0, 8);
  if (!recent.length) return <p className="text-sm text-lot-muted">No sales yet.</p>;
  return (
    <ul className="divide-y divide-lot-hair text-sm">
      {recent.map((c) => (
        <li key={c.row} className="flex items-center justify-between gap-3 py-2">
          <span className="min-w-0">
            <span className="block truncate font-bold">{carName(c)}</span>
            <span className="block text-xs text-lot-muted">
              {c.purchaseDate ?? '?'} → {c.soldDate} · {c.daysHeld === null ? '?' : `${c.daysHeld}d`}
            </span>
          </span>
          <span className={`tabular shrink-0 font-bold ${c.profit !== null && c.profit < 0 ? 'text-light-red' : ''}`}>
            {c.profit === null ? 'no figure' : usd(c.profit)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Unlisted({ cars, owner, vehicles, todayKey }: Props) {
  if (!cars) return SHEET_DOWN;
  const live = new Set(vehicles.filter((v) => v.listing_status === 'active' && v.stock_number).map((v) => v.stock_number!.toUpperCase()));
  const byStock = new Map(vehicles.filter((v) => v.stock_number).map((v) => [v.stock_number!.toUpperCase(), v]));
  const owned = cars.filter(
    (c) => (c.state === 'in_stock' || c.state === 'in_repair') && (owner === 'all' || c.owner === owner) && !(c.stock && live.has(c.stock.toUpperCase())),
  );
  if (!owned.length) return <p className="text-sm text-lot-muted">Every car on the lot is live on the site.</p>;
  return (
    <ul className="divide-y divide-lot-hair text-sm">
      {owned.map((c) => {
        const v = c.stock ? byStock.get(c.stock.toUpperCase()) : undefined;
        const days = daysOnLot(c, todayKey);
        const body = (
          <>
            <span className="min-w-0">
              <span className="block truncate font-bold">{carName(c)}</span>
              <span className="block text-xs text-lot-muted">
                {[c.stock ?? 'no stock #', c.state === 'in_repair' ? 'in repair' : v ? v.listing_status : 'not in the admin'].join(' · ')}
              </span>
            </span>
            <span className="tabular shrink-0 font-bold">{days === null ? '–' : `${days}d`}</span>
          </>
        );
        return (
          <li key={c.row}>
            {v ? (
              <Link href={`/admin/inventory/${v.id}`} className="flex min-h-11 items-center justify-between gap-3 py-2">
                {body}
              </Link>
            ) : (
              <div className="flex min-h-11 items-center justify-between gap-3 py-2">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Days({ cars, owner, range }: Props) {
  if (!cars) return SHEET_DOWN;
  const now = summarizeSales(soldIn(cars, owner, range.from, range.to));
  const prev = summarizeSales(soldIn(cars, owner, range.prevFrom, range.prevTo));
  if (now.avgDaysHeld === null) return <p className="text-sm text-lot-muted">No dated sales in {range.label}.</p>;
  const diff = prev.avgDaysHeld === null ? null : Math.round(now.avgDaysHeld) - Math.round(prev.avgDaysHeld);
  return (
    <div>
      <p className="tabular text-[28px] font-bold leading-tight">{Math.round(now.avgDaysHeld)} days</p>
      <p className="text-xs text-lot-muted">
        {diff === null ? `no dated sales in ${range.prevLabel}` : diff === 0 ? `same as ${range.prevLabel}` : (
          // Fewer days to sell is the good direction.
          <span className={diff < 0 ? 'text-light-green' : 'text-light-red'}>
            {diff < 0 ? '▼' : '▲'} {Math.abs(diff)} vs {range.prevLabel}
          </span>
        )}
        {' · '}average purchase to sale, {now.sold} sales
      </p>
    </div>
  );
}

const FUNNEL = [
  { label: 'New', reached: ['new', 'contacted', 'appointment', 'showed', 'sold', 'lost'] },
  { label: 'Contacted', reached: ['contacted', 'appointment', 'showed', 'sold'] },
  { label: 'Appointment', reached: ['appointment', 'showed', 'sold'] },
  { label: 'Showed', reached: ['showed', 'sold'] },
  { label: 'Sold', reached: ['sold'] },
];

function Funnel({ leads, range }: Props) {
  if (!leads) return <p className="text-sm text-lot-muted">Leads could not be loaded.</p>;
  const inPeriod = leads.filter((l) => {
    const day = nyDateKey(new Date(l.created_at));
    return l.status !== LEGACY_STATUS && l.lead_type !== SUBSCRIBER_TYPE && day >= range.from && day <= range.to;
  });
  if (!inPeriod.length) return <p className="text-sm text-lot-muted">No leads came in during {range.label}.</p>;
  const rows = FUNNEL.map((f) => ({ label: f.label, n: inPeriod.filter((l) => f.reached.includes(l.status)).length }));
  const top = rows[0].n || 1;
  return (
    <div>
      <ol className="space-y-2">
        {rows.map((r) => (
          <li key={r.label} className="text-sm">
            <div className="mb-1 flex justify-between">
              <span className="font-bold">{r.label}</span>
              <span className="tabular font-bold">{r.n}</span>
            </div>
            <div className="h-2.5 rounded-full bg-lot-ground">
              <div className="h-2.5 rounded-full bg-lot-line" style={{ width: `${(r.n / top) * 100}%` }} />
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-lot-muted">By each lead&apos;s current stage. Lost leads count as new only.</p>
    </div>
  );
}

/** Ty's profit this month against his monthly bar. Always Ty's: the bar is the dealership's rent and payroll. */
function MonthlyBar({ cars, monthlyBar, todayKey }: Props) {
  if (monthlyBar === null) {
    return (
      <p className="text-sm text-lot-muted">
        No bar set. <Link href="/admin/settings" className="font-bold text-lot-line">Set it in Settings</Link>.
      </p>
    );
  }
  if (!cars) return SHEET_DOWN;
  const profit = summarizeSales(soldIn(cars, 'Ty', `${todayKey.slice(0, 7)}-01`, todayKey)).profit;
  const share = monthlyBar > 0 ? Math.max(0, Math.min(1, profit / monthlyBar)) : 1;
  const left = monthlyBar - profit;
  return (
    <div>
      <p className="tabular text-[28px] font-bold leading-tight">
        {usd(profit)} <span className="text-base text-lot-muted">of {usd(monthlyBar)}</span>
      </p>
      <div
        className="mt-2 h-2.5 rounded-full bg-lot-ground"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={monthlyBar}
        aria-valuenow={Math.max(0, profit)}
        aria-label="Profit this month against the monthly bar"
      >
        <div className={`h-2.5 rounded-full ${left <= 0 ? 'bg-light-green' : 'bg-lot-line'}`} style={{ width: `${share * 100}%` }} />
      </div>
      <p className="mt-1 text-xs text-lot-muted">{left <= 0 ? `Cleared by ${usd(-left)}.` : `${usd(left)} to go this month.`}</p>
    </div>
  );
}
