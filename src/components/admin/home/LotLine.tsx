'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { usd } from './money';
import { band, ZONES, carName, type HomeCar, type HomeVehicle } from './home-types';

type Station = HomeCar & { days: number | null };

const DOT = { green: 'bg-light-green', yellow: 'bg-light-yellow', red: 'bg-light-red' } as const;

/** Every car still owned as a station on a strip map, coloured by days on the lot. */
export default function LotLine({ stations, vehicles }: { stations: Station[]; vehicles: HomeVehicle[] }) {
  const [openRow, setOpenRow] = useState<number | null>(null);
  const open = stations.find((s) => s.row === openRow) ?? null;
  const byStock = new Map(vehicles.filter((v) => v.stock_number).map((v) => [v.stock_number!.toUpperCase(), v]));
  const vehicleOf = (s: Station) => (s.stock ? byStock.get(s.stock.toUpperCase()) : undefined);

  const dated = stations.filter((s) => s.days !== null).sort((a, b) => a.days! - b.days!);
  const undated = stations.filter((s) => s.days === null);
  const maxDays = Math.max(45, ...dated.map((s) => s.days!));
  const pos = (d: number) => `${(d / maxDays) * 100}%`;

  useEffect(() => {
    if (openRow === null) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenRow(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openRow]);

  if (!stations.length) return <p className="text-sm text-lot-muted">No cars on the lot.</p>;

  const station = (s: Station) => {
    const b = s.days === null ? null : band(s.days);
    const v = vehicleOf(s);
    return (
      <li key={s.row}>
        <button type="button" onClick={() => setOpenRow(s.row)} className="relative flex min-h-12 w-full items-center gap-3 py-1 text-left">
          <span
            className={`z-10 h-5 w-5 shrink-0 rounded-full border-4 border-lot-ink ${b ? DOT[b] : 'bg-white'}`}
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-bold">{carName(s)}</span>
            <span className="block truncate text-xs text-lot-muted">
              {[s.stock, s.state === 'in_repair' ? 'in repair' : v ? v.listing_status : 'not on site', s.owner !== 'Ty' ? s.owner : null]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
          <span className="tabular shrink-0 text-[15px] font-bold">{s.days === null ? (s.state === 'in_repair' ? 'paused' : 'no date') : `${s.days}d`}</span>
        </button>
      </li>
    );
  };

  return (
    <div>
      {/* Desktop strip map: stations placed by days on the lot. Names are in the lists below, so they never collide. */}
      <div className="relative mb-6 hidden h-16 lg:block" aria-hidden="true">
        {ZONES.map((z, i) => {
          const start = [0, 21, 31][i];
          const end = [21, 31, maxDays + 1][i];
          return (
            <div
              key={z.band}
              className={`absolute inset-y-0 ${z.dot} opacity-[0.07]`}
              style={{ left: pos(Math.min(start, maxDays)), width: `calc(${pos(Math.min(end, maxDays) - Math.min(start, maxDays))})` }}
            />
          );
        })}
        <div className="absolute left-0 right-0 top-1/2 h-1.5 -translate-y-1/2 bg-lot-ink" />
        {dated.map((s) => (
          <button
            key={s.row}
            type="button"
            tabIndex={-1}
            onClick={() => setOpenRow(s.row)}
            title={`${carName(s)} · ${s.days}d`}
            className="absolute top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
            style={{ left: pos(s.days!) }}
          >
            <span className={`h-5 w-5 rounded-full border-4 border-lot-ink ${DOT[band(s.days!)]}`} />
          </button>
        ))}
        <span className="lot-label absolute -bottom-5 left-0">0d</span>
        <span className="lot-label absolute -bottom-5 right-0">{maxDays}d</span>
      </div>

      <div className="grid gap-x-6 lg:grid-cols-3">
        {ZONES.map((z) => {
          const rows = dated.filter((s) => band(s.days!) === z.band);
          return (
            <section key={z.band} className="relative" aria-label={z.label}>
              <p className="lot-label relative z-10 flex items-center gap-2 bg-white py-1">
                <span className={`h-2.5 w-2.5 rounded-full ${z.dot}`} aria-hidden="true" />
                {z.label} · {rows.length}
              </p>
              {rows.length ? (
                <ol className="relative">
                  <span className="absolute bottom-3 left-[7px] top-3 w-1.5 bg-lot-ink" aria-hidden="true" />
                  {rows.map(station)}
                </ol>
              ) : (
                <p className="pb-2 text-sm text-lot-muted">None.</p>
              )}
            </section>
          );
        })}
      </div>
      {undated.length > 0 && (
        <section className="mt-2" aria-label="No purchase date">
          <p className="lot-label">No purchase date on the sheet · {undated.length}</p>
          <ol>{undated.map(station)}</ol>
        </section>
      )}

      {open && (
        <div className="fixed inset-0 z-40 flex items-end lg:items-stretch lg:justify-end" role="dialog" aria-modal="true" aria-label={carName(open)}>
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={() => setOpenRow(null)} />
          <div className="relative w-full rounded-t-[6px] bg-white pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.25)] lg:h-full lg:w-[400px] lg:rounded-none">
            <div className="lot-band lot-band-top flex items-start justify-between gap-3 px-4 pb-4 pt-5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-white/70">{open.stock ?? 'No stock #'}</p>
                <h3 className="text-xl font-bold">{carName(open)}</h3>
              </div>
              <button type="button" onClick={() => setOpenRow(null)} aria-label="Close car" className="flex h-11 w-11 items-center justify-center text-white/80">
                <X size={22} />
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 text-sm">
              {[
                ['Owner', open.owner],
                ['Bought', open.purchaseDate ?? 'not on sheet'],
                ['Source', open.source ?? '–'],
                ['Days on lot', open.days === null ? (open.state === 'in_repair' ? 'paused (repair start not set)' : 'no date') : `${open.days}${open.state === 'in_repair' ? ', paused' : ''}`],
                ['Into car (Ty’s sheet)', open.totalIntoCar === null ? 'not on sheet' : usd(open.totalIntoCar)],
                ['Asking', vehicleOf(open)?.price ? usd(vehicleOf(open)!.price!) : open.askingPrice !== null ? usd(open.askingPrice) : 'no price'],
                ['State', open.state === 'in_repair' ? 'In repair' : vehicleOf(open)?.listing_status ?? 'not on site'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="lot-label">{k}</dt>
                  <dd className="tabular font-bold">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="grid grid-cols-2 gap-2 px-4">
              {vehicleOf(open) ? (
                <Link href={`/admin/inventory/${vehicleOf(open)!.id}`} className="btn-admin">
                  Edit price
                </Link>
              ) : (
                <span className="text-sm text-lot-muted">Not in the admin yet</span>
              )}
              <Link href="/admin/inventory" className="btn-admin-outline">
                Open in Cars
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
