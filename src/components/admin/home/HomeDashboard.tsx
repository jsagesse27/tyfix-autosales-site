'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUp, ArrowDown, X, Plus } from 'lucide-react';
import {
  soldIn, summarizeSales, summarizeStock, profitDiffers, daysOnLot, periodRange, cumulativeProfit,
  type OwnerFilter, type Period,
} from '@/lib/ledger-rules';
import { leadLight, LEGACY_STATUS, SUBSCRIBER_TYPE } from '@/lib/lead-rules';
import { addDaysKey, parseTime12 } from '@/lib/ny-time';
import { needsListing } from '@/lib/listing';
import { carOf } from '@/lib/sweep-rules';
import { saveHomePrefs } from '@/app/admin/home-actions';
import Bullet from '@/components/admin/Bullet';
import AlertsToggle from '@/components/admin/AlertsToggle';
import { usd } from './money';
import ProfitTrend from './ProfitTrend';
import LotLine from './LotLine';
import AskCard from './AskCard';
import Widget from './Widgets';
import { WIDGET_IDS, WIDGET_INFO, type WidgetId } from './widget-ids';
import { carName, type HomeCar, type HomeLead, type HomeAppointment, type HomeVehicle } from './home-types';

export type { HomeCar, HomeLead, HomeAppointment, HomeVehicle };

const OWNERS: { id: OwnerFilter; label: string; text: string }[] = [
  { id: 'Ty', label: 'Ty', text: 'Ty’s cars' },
  { id: 'Suave', label: 'Suave', text: 'Suave’s cars' },
  { id: 'all', label: 'Both', text: 'both owners' },
];
const PERIODS: { id: Period; label: string }[] = [
  { id: 'this_month', label: 'This month' },
  { id: 'last_month', label: 'Last month' },
  { id: 'last_30', label: 'Last 30 days' },
];
const SHEET_DOWN = 'Sheet unreachable, try again shortly.';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDay = (key: string) => `${MONTHS[+key.slice(5, 7) - 1]} ${+key.slice(8)}`;
const readTime = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Counts up to `target` in ~600 ms (ease-out, no overshoot); instant when the viewer asks for less motion. */
function useCountUp(target: number): number {
  const [value, setValue] = useState(0);
  const shown = useRef(0); // the value on screen, so a new target starts from it
  useEffect(() => {
    const ms = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600;
    const start = performance.now();
    const a = shown.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = ms ? Math.min(1, (t - start) / ms) : 1;
      shown.current = a + (target - a) * (1 - (1 - k) ** 3);
      setValue(shown.current);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return value;
}

function Tile({
  index,
  label,
  value,
  format,
  change,
  children,
}: {
  index: number;
  label: string;
  value: number | null;
  format: (n: number) => string;
  change?: React.ReactNode;
  children: React.ReactNode;
}) {
  const shown = useCountUp(value ?? 0);
  return (
    <div className="lot-reveal bg-white p-3" style={{ animationDelay: `${index * 60}ms` }}>
      <p className="lot-label">{label}</p>
      {value === null ? (
        <p className="mt-1 text-sm font-bold text-lot-muted">{SHEET_DOWN}</p>
      ) : (
        <>
          <p className="tabular text-[28px] font-bold leading-tight tracking-tight">
            <span aria-hidden="true">{format(Math.round(shown))}</span>
            <span className="sr-only">{format(value)}</span>
          </p>
          {change && <p className="text-xs font-bold">{change}</p>}
        </>
      )}
      <div className="mt-0.5 text-[11px] leading-snug text-lot-muted">{children}</div>
    </div>
  );
}

function Change({ diff, prevLabel, money }: { diff: number; prevLabel: string; money?: boolean }) {
  if (diff === 0) return <span className="text-lot-muted">same as {prevLabel}</span>;
  const up = diff > 0;
  return (
    <span className={up ? 'text-light-green' : 'text-light-red'}>
      {up ? '▲' : '▼'} {money ? usd(Math.abs(diff)) : Math.abs(diff)} vs {prevLabel}
    </span>
  );
}

function Panel({ bullet, title, action, children, flash }: { bullet: string; title: string; action?: React.ReactNode; children: React.ReactNode; flash?: boolean }) {
  return (
    <section className={`admin-card !p-4 ${flash ? 'lot-flash' : ''}`} aria-label={title}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[15px] font-bold">
          <Bullet letter={bullet} tone="idle" size={26} />
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function HomeDashboard({
  cars,
  readAt,
  fromSnapshot,
  leads,
  appointments,
  vehicles,
  layout: initialLayout,
  owner: initialOwner,
  todayKey,
  nowIso,
  monthlyBar,
}: {
  cars: HomeCar[] | null;
  readAt: string | null;
  fromSnapshot: boolean;
  leads: HomeLead[] | null;
  appointments: HomeAppointment[];
  vehicles: HomeVehicle[];
  layout: string[];
  owner: OwnerFilter;
  todayKey: string;
  nowIso: string;
  monthlyBar: number | null;
}) {
  const [owner, setOwner] = useState<OwnerFilter>(initialOwner);
  const [period, setPeriod] = useState<Period>('this_month');
  const [layout, setLayout] = useState<WidgetId[]>(
    initialLayout.filter((id): id is WidgetId => (WIDGET_IDS as readonly string[]).includes(id)),
  );
  const [drawer, setDrawer] = useState(false);
  const [noPriceOpen, setNoPriceOpen] = useState(false);
  const [flash, setFlash] = useState<WidgetId | null>(null);
  const [saveError, setSaveError] = useState(false);
  const now = new Date(nowIso);

  const save = (nextLayout: WidgetId[], nextOwner: OwnerFilter) =>
    saveHomePrefs(nextLayout, nextOwner).then((r) => setSaveError(!r.ok));
  const chooseOwner = (o: OwnerFilter) => {
    setOwner(o);
    save(layout, o);
  };
  const changeLayout = (next: WidgetId[]) => {
    setLayout(next);
    save(next, owner);
  };
  const addWidget = (id: WidgetId) => {
    changeLayout([...layout, id]);
    setDrawer(false);
    setFlash(id);
    setTimeout(() => setFlash(null), 1200);
  };
  const move = (i: number, by: number) => {
    const next = [...layout];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    changeLayout(next);
  };

  useEffect(() => {
    if (!drawer && !noPriceOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setDrawer(false);
      setNoPriceOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer, noPriceOpen]);

  const range = periodRange(period, todayKey);
  const ownerText = OWNERS.find((o) => o.id === owner)!.text;
  const byStock = new Map(vehicles.filter((v) => v.stock_number).map((v) => [v.stock_number!.toUpperCase(), v]));

  // Money, from Ty's sheet.
  const stock = cars ? summarizeStock(cars, owner) : null;
  const periodSold = cars ? soldIn(cars, owner, range.from, range.to) : [];
  const sales = cars ? summarizeSales(periodSold) : null;
  const prev = cars ? summarizeSales(soldIn(cars, owner, range.prevFrom, range.prevTo)) : null;
  const differs = cars ? profitDiffers(periodSold, 'all').differs : 0;
  const onLot = cars
    ? cars
        .filter((c) => (c.state === 'in_stock' || c.state === 'in_repair') && (owner === 'all' || c.owner === owner))
        .map((c) => ({ ...c, days: daysOnLot(c, todayKey) }))
    : [];
  // Site price first (what the public sees, and what To list uses), then the sheet's.
  const noPrice = onLot.filter((c) => !((c.stock && byStock.get(c.stock.toUpperCase())?.price) || c.askingPrice));

  // Leads, from Supabase.
  const salesLeads = (leads ?? []).filter((l) => l.status !== LEGACY_STATUS && l.lead_type !== SUBSCRIBER_TYPE);
  const lit = salesLeads.map((l) => ({ ...l, light: leadLight(l, now) }));
  const overdue = lit.filter((l) => l.light === 'red');
  const dueToday = lit.filter((l) => l.light === 'yellow');
  const waiting = lit.filter((l) => l.light === 'red' || l.light === 'yellow' || l.status === 'new').length;

  // Today.
  const toList = vehicles.filter(needsListing);
  const minutes = (t: string) => {
    try {
      const { h, m } = parseTime12(t);
      return h * 60 + m;
    } catch {
      return 24 * 60;
    }
  };
  const todayRows = [
    ...[...overdue, ...dueToday]
      .sort((a, b) => (a.next_follow_up_at ?? '').localeCompare(b.next_follow_up_at ?? ''))
      .slice(0, 6)
      .map((l) => ({
        key: `l${l.id}`,
        dot: l.light === 'red' ? 'bg-light-red' : 'bg-light-yellow',
        href: `/admin/leads?lead=${l.id}`,
        text: [`Call ${l.name}`, carOf({ ...l, vehicle: null })].filter(Boolean).join(' about '),
        note: l.light === 'red' ? 'overdue' : 'due today',
      })),
    ...[...appointments]
      .sort((a, b) => minutes(a.preferred_time) - minutes(b.preferred_time))
      .map((a) => ({
        key: `a${a.id}`,
        dot: 'bg-light-yellow',
        href: '/admin/appointments',
        text: `Appointment ${a.preferred_time}, ${a.name}${a.vehicle_interest ? `, ${a.vehicle_interest}` : ''}`,
        note: '',
      })),
    ...toList.slice(0, 5).map((v) => ({
      key: `v${v.id}`,
      dot: 'bg-light-yellow',
      href: `/admin/inventory/${v.id}`,
      text: `List the ${carName(v)}`,
      note: !v.price && !(v.photos?.length) ? 'no price, no photos' : !v.price ? 'no price' : 'no photos',
    })),
  ];

  // Trend: this period so far against the whole of the period before.
  const chartPrevTo = period === 'this_month' ? addDaysKey(range.from, -1) : range.prevTo;
  const current = cars ? cumulativeProfit(cars, owner, range.from, range.to) : [];
  const previous = cars ? cumulativeProfit(cars, owner, range.prevFrom, chartPrevTo) : [];

  const pill = (on: boolean) =>
    `min-h-11 flex-1 rounded-full border px-3 text-sm font-bold ${on ? 'border-lot-ink bg-lot-ink text-white' : 'border-lot-hair bg-white text-lot-muted'}`;

  return (
    <div className="mx-auto max-w-[1200px] space-y-4">
      {/* Owner and period */}
      <div className="flex items-center gap-2">
        <div className="flex flex-1 gap-1.5 sm:max-w-xs" role="group" aria-label="Whose cars">
          {OWNERS.map((o) => (
            <button key={o.id} type="button" aria-pressed={owner === o.id} onClick={() => chooseOwner(o.id)} className={pill(owner === o.id)}>
              {o.label}
            </button>
          ))}
        </div>
        <select
          aria-label="Period"
          className="input-field min-h-11 w-auto font-bold"
          value={period}
          onChange={(e) => setPeriod(e.target.value as Period)}
        >
          {PERIODS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {fromSnapshot && readAt && (
        <p className="rounded-[6px] border border-light-yellow bg-white px-3 py-2 text-sm font-bold" role="status">
          Sheet unreachable. From the last good copy, {readTime(readAt)}.
        </p>
      )}

      {/* Four tiles */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[6px] border border-lot-hair bg-lot-hair lg:grid-cols-4">
        <Tile index={0} label="In stock" value={stock?.money ?? null} format={usd}>
          {stock && (
            <>
              {stock.count} cars · {ownerText}
              {stock.inRepair.count > 0 && ` · ${stock.inRepair.count} in repair`}
              {stock.missingCost > 0 && <span className="font-bold text-[#8a6200]"> · {stock.missingCost} without cost</span>}
              {noPrice.length > 0 && (
                <>
                  {' · '}
                  <button type="button" onClick={() => setNoPriceOpen(true)} className="font-bold text-light-red underline">
                    {noPrice.length} missing price
                  </button>
                </>
              )}
            </>
          )}
        </Tile>
        <Tile
          index={1}
          label={`Sold, ${range.label}`}
          value={sales?.sold ?? null}
          format={(n) => String(n)}
          change={sales && prev && <Change diff={sales.sold - prev.sold} prevLabel={range.prevLabel} />}
        >
          {prev && `cars · vs ${prev.sold} in ${range.prevLabel} · ${ownerText}`}
        </Tile>
        <Tile
          index={2}
          label={`Profit, ${range.label}`}
          value={sales?.profit ?? null}
          format={usd}
          change={sales && prev && <Change diff={sales.profit - prev.profit} prevLabel={range.prevLabel} money />}
        >
          {sales && (
            <>
              Ty’s sheet profit
              {sales.missingProfit > 0 && <span className="font-bold text-[#8a6200]"> · {sales.missingProfit} sale{sales.missingProfit > 1 ? 's' : ''} without a figure</span>}
              {differs > 0 && <span className="font-bold text-[#8a6200]"> · {differs} row{differs > 1 ? 's' : ''} differ</span>}
            </>
          )}
        </Tile>
        <Tile index={3} label="Leads waiting" value={leads ? waiting : null} format={(n) => String(n)}>
          {leads ? (
            <>
              <span className={overdue.length ? 'font-bold text-light-red' : ''}>{overdue.length} overdue</span> · {dueToday.length} due today
            </>
          ) : (
            'Leads could not be loaded.'
          )}
        </Tile>
      </div>

      <AskCard />

      <AlertsToggle compact />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Panel bullet="L" title="Lot Line" action={<Link href="/admin/inventory" className="text-sm font-bold text-lot-line">All cars →</Link>}>
            {cars ? <LotLine stations={onLot} vehicles={vehicles} /> : <p className="text-sm text-lot-muted">{SHEET_DOWN}</p>}
          </Panel>
          <Panel bullet="P" title={`Profit, ${range.label}`}>
            {!cars ? (
              <p className="text-sm text-lot-muted">{SHEET_DOWN}</p>
            ) : (
              <>
                <ProfitTrend
                  current={current}
                  previous={previous}
                  label={range.label}
                  prevLabel={range.prevLabel}
                  dayLabel={(i) => shortDay(addDaysKey(range.from, i))}
                />
                {sales && sales.sold === 0 && <p className="mt-2 text-sm text-lot-muted">No sales in {range.label} yet.</p>}
              </>
            )}
          </Panel>
        </div>

        <Panel bullet="T" title="Today">
          {todayRows.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-lot-muted">
              <span className="h-2.5 w-2.5 rounded-full bg-light-green" aria-hidden="true" /> Nothing needs you today.
            </p>
          ) : (
            <ul className="divide-y divide-lot-hair">
              {todayRows.map((r) => (
                <li key={r.key}>
                  <Link href={r.href} className="flex min-h-11 items-start gap-2.5 py-2 text-sm">
                    <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${r.dot}`} aria-hidden="true" />
                    <span>
                      <span className="font-bold">{r.text}</span>
                      {r.note && <span className="text-lot-muted"> ({r.note})</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Widgets the admin added, in their order */}
      {layout.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {layout.map((id, i) => (
            <Panel
              key={id}
              bullet={WIDGET_INFO[id].title[0]}
              title={WIDGET_INFO[id].title}
              flash={flash === id}
              action={
                <div className="flex">
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${WIDGET_INFO[id].title} up`} className="flex h-11 w-11 items-center justify-center text-lot-muted disabled:opacity-30">
                    <ArrowUp size={18} />
                  </button>
                  <button type="button" disabled={i === layout.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${WIDGET_INFO[id].title} down`} className="flex h-11 w-11 items-center justify-center text-lot-muted disabled:opacity-30">
                    <ArrowDown size={18} />
                  </button>
                  <button type="button" onClick={() => changeLayout(layout.filter((w) => w !== id))} aria-label={`Remove ${WIDGET_INFO[id].title}`} className="flex h-11 w-11 items-center justify-center text-lot-muted">
                    <X size={18} />
                  </button>
                </div>
              }
            >
              <Widget id={id} cars={cars} owner={owner} range={range} leads={leads} vehicles={vehicles} todayKey={todayKey} monthlyBar={monthlyBar} />
            </Panel>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setDrawer(true)} className="btn-admin-outline">
          <Plus size={18} /> Add widget
        </button>
        <p className="text-xs text-lot-muted">
          {saveError && <span className="font-bold text-light-red">Layout not saved. </span>}
          {readAt && (fromSnapshot ? `From the last good copy, ${readTime(readAt)}.` : `Money from Ty’s sheet, read ${readTime(readAt)}.`)}
        </p>
      </div>

      {/* Add widget: bottom sheet on phone, drawer from the right on desktop */}
      {drawer && (
        <div className="fixed inset-0 z-40 flex items-end lg:items-stretch lg:justify-end" role="dialog" aria-modal="true" aria-label="Add widget">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
          <div className="lot-slide relative max-h-[85vh] w-full overflow-y-auto rounded-t-[6px] bg-lot-ground pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.25)] lg:h-full lg:max-h-none lg:w-[420px] lg:rounded-none">
            <div className="lot-band lot-band-top flex items-center justify-between px-4 pb-3 pt-4">
              <h2 className="text-lg font-bold">Add widget</h2>
              <button type="button" onClick={() => setDrawer(false)} aria-label="Close" className="flex h-11 w-11 items-center justify-center text-white/80">
                <X size={22} />
              </button>
            </div>
            <ul className="space-y-2 p-4">
              {WIDGET_IDS.map((id) => {
                const on = layout.includes(id);
                return (
                  <li key={id} className="admin-card flex items-center gap-3 !p-3">
                    <Bullet letter={WIDGET_INFO[id].title[0]} tone="idle" size={30} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{WIDGET_INFO[id].title}</span>
                      <span className="block text-xs text-lot-muted">{WIDGET_INFO[id].blurb}</span>
                    </span>
                    {on ? (
                      <button type="button" onClick={() => changeLayout(layout.filter((w) => w !== id))} className="btn-admin-outline !px-3">
                        Remove
                      </button>
                    ) : (
                      <button type="button" onClick={() => addWidget(id)} className="btn-admin !px-3">
                        Add
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* Cars on the lot with no asking price */}
      {noPriceOpen && (
        <div className="fixed inset-0 z-40 flex items-end lg:items-center lg:justify-center" role="dialog" aria-modal="true" aria-label="Cars missing a price">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={() => setNoPriceOpen(false)} />
          <div className="relative w-full rounded-t-[6px] bg-white p-4 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.25)] lg:max-w-md lg:rounded-[6px]">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-bold">Missing an asking price</h2>
              <button type="button" onClick={() => setNoPriceOpen(false)} aria-label="Close" className="flex h-11 w-11 items-center justify-center text-lot-muted">
                <X size={20} />
              </button>
            </div>
            <ul className="divide-y divide-lot-hair">
              {noPrice.map((c) => {
                const v = c.stock ? byStock.get(c.stock.toUpperCase()) : undefined;
                return (
                  <li key={c.row} className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm">
                    <span>
                      <span className="block font-bold">{carName(c)}</span>
                      <span className="text-xs text-lot-muted">{c.stock ?? 'no stock #'}</span>
                    </span>
                    {v ? (
                      <Link href={`/admin/inventory/${v.id}`} className="btn-admin !px-3">
                        Add price
                      </Link>
                    ) : (
                      <span className="text-xs text-lot-muted">not in the admin</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
