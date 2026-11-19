// The intake sheet as cars, for Home's money figures. A port of JOVIS's
// collector (scripts/collect_car_intake.py) and metrics
// (scripts/generate_metrics.py), so Home and the JOVIS report agree on the
// same sheet. Change a rule here only together with those two.
// Pure, no app imports: `npm run check:ledger`.
import { addDaysKey } from './ny-time.ts';
import { canonMake, canonSource } from './canon.ts';

export class LedgerHeaderError extends Error {}

/** The sheet header each field is read from. Found by name, never position. */
const HEADERS = {
  stock: 'Stock #',
  year: 'Year',
  make: 'Make',
  model: 'Model',
  purchaseDate: 'date of purchase',
  source: 'Acquisition Source',
  whatsNeeded: "What's Needed",
  totalIntoCar: 'Total Into Car ($)',
  askingPrice: 'Asking Price ($)',
  soldPrice: 'Sold Price ($)',
  soldDate: 'Sold Date',
  soldTo: 'Sold To',
  profit: 'profit',
  owner: 'Owner',
} as const;
type Field = keyof typeof HEADERS;

export type CarState = 'in_stock' | 'in_repair' | 'sold' | 'kept' | 'junked';

export type LedgerCar = {
  row: number;
  stock: string | null;
  year: string | null;
  /** Lowercase canonical make (canon.ts), so "chevy" and "Chevrolet" are one make. */
  make: string;
  model: string | null;
  /** Trimmed sheet label; blank means Ty. */
  owner: string;
  /** Canonical source group (canon.ts). */
  source: string | null;
  /** The source as typed on the sheet. Server-only: one row once held a phone number. */
  sourceRaw: string | null;
  purchaseDate: string | null;
  totalIntoCar: number | null;
  askingPrice: number | null;
  soldPrice: number | null;
  soldDate: string | null;
  soldTo: string | null;
  /** Ty's sheet `profit` column, the profit of record. */
  profit: number | null;
  state: CarState;
  /** Purchase to sale, sold cars only; a sale dated before the buy is a typo, not a fact. */
  daysHeld: number | null;
  /**
   * The admin's repair clock (vehicles.repair_since / repair_days), joined by
   * stock number in ledger.ts. Not on the sheet, so parseLedger never sets
   * them and JOVIS's collector has no counterpart: admin-only.
   */
  repairSince?: string | null;
  repairDays?: number;
};

// Placeholders typed into cells. Case-insensitive.
const NULLISH = new Set(['', 'n/a', 'na', 'none', 'unknown', 'tbd', '-', '?']);
// Dates the operator confirmed are genuinely unknown and must never be inferred.
const DATE_UNKNOWN = new Set(['2/??/', '2/26', '2025']);
const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;

export function num(cell: string | undefined): number | null {
  const t = (cell ?? '').trim();
  if (NULLISH.has(t.toLowerCase())) return null;
  const cleaned = t.replace(/\$/g, '').replace(/,/g, '').trim();
  return NUMBER.test(cleaned) ? Number(cleaned) : null;
}

function text(cell: string | undefined): string | null {
  const t = (cell ?? '').trim();
  return t || null;
}

const pad = (n: number) => String(n).padStart(2, '0');

function isoIfReal(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
}

/** Complete dates only: YYYY-MM-DD, M/D/YYYY, M/D/YY (00–68 → 2000s, as Python's %y). */
export function asDate(cell: string | undefined): string | null {
  const t = (cell ?? '').trim();
  if (!t || NULLISH.has(t.toLowerCase()) || DATE_UNKNOWN.has(t)) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return isoIfReal(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return isoIfReal(+m[3], +m[1], +m[2]);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/.exec(t);
  if (m) return isoIfReal((+m[3] <= 68 ? 2000 : 1900) + +m[3], +m[1], +m[2]);
  return null;
}

/** A bare "M/D" with no year. */
function partialMD(cell: string | undefined): [number, number] | null {
  const t = (cell ?? '').trim();
  if (!t || DATE_UNKNOWN.has(t) || NULLISH.has(t.toLowerCase())) return null;
  const m = /^(\d+)\/(\d+)$/.exec(t);
  if (!m) return null;
  const month = +m[1];
  const day = +m[2];
  return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? [month, day] : null;
}

/** Year for a bare M/D from the nearest complete dates above and below; null if none fits between them. */
export function resolveYear(month: number, day: number, before: string | null, after: string | null): string | null {
  const candidates = new Set<number>();
  for (const n of [before, after]) {
    if (n) {
      const y = +n.slice(0, 4);
      candidates.add(y - 1).add(y).add(y + 1);
    }
  }
  for (const y of [...candidates].sort((a, b) => a - b)) {
    const iso = isoIfReal(y, month, day);
    if (!iso) continue;
    if (before && iso < before) continue;
    if (after && iso > after) continue;
    return iso;
  }
  return null;
}

function daysBetween(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  const d = (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000;
  return Number.isFinite(d) && d >= 0 ? d : null;
}

/**
 * Sheet grid (formatted values, header row first) → cars, plus counts of
 * cells that held something unreadable. A missing or duplicate header throws:
 * a wrong number is worse than no number.
 */
export function parseLedger(grid: string[][]): { cars: LedgerCar[]; drops: Record<string, number> } {
  const header = (grid[0] ?? []).map((h) => (h ?? '').trim());
  const at = {} as Record<Field, number>;
  for (const [field, name] of Object.entries(HEADERS) as [Field, string][]) {
    const n = header.filter((h) => h === name).length;
    if (n === 0) throw new LedgerHeaderError(`Sheet column "${name}" is missing.`);
    if (n > 1) throw new LedgerHeaderError(`Sheet column "${name}" appears ${n} times.`);
    at[field] = header.indexOf(name);
  }

  const drops: Record<string, number> = {};
  const drop = (f: string) => (drops[f] = (drops[f] ?? 0) + 1);
  type Draft = Omit<LedgerCar, 'state' | 'daysHeld'> & { whatsNeeded: string | null; partial: Partial<Record<'purchaseDate' | 'soldDate', [number, number]>> };
  const drafts: Draft[] = [];

  grid.slice(1).forEach((raw, i) => {
    if (!raw.some((c) => (c ?? '').trim())) return;
    const cell = (f: Field) => raw[at[f]];
    const make = text(cell('make'));
    if (!make) return; // the sheet is padded with blank rows
    const partial: Draft['partial'] = {};
    const date = (f: 'purchaseDate' | 'soldDate') => {
      const v = asDate(cell(f));
      if (v) return v;
      const md = partialMD(cell(f));
      if (md) partial[f] = md;
      else if (!NULLISH.has((cell(f) ?? '').trim().toLowerCase())) drop(f);
      return null;
    };
    const money = (f: Field) => {
      const v = num(cell(f));
      if (v === null && !NULLISH.has((cell(f) ?? '').trim().toLowerCase())) drop(f);
      return v;
    };
    drafts.push({
      row: i + 2,
      stock: text(cell('stock')),
      year: text(cell('year')),
      make: canonMake(make),
      model: text(cell('model')),
      owner: text(cell('owner')) ?? 'Ty',
      source: canonSource(cell('source')),
      sourceRaw: text(cell('source')),
      purchaseDate: date('purchaseDate'),
      totalIntoCar: money('totalIntoCar'),
      askingPrice: money('askingPrice'),
      soldPrice: money('soldPrice'),
      soldDate: date('soldDate'),
      soldTo: text(cell('soldTo')),
      profit: money('profit'),
      whatsNeeded: text(cell('whatsNeeded')),
      partial,
    });
  });

  // Second pass: bare M/D dates take their year from neighbouring complete dates.
  for (const f of ['purchaseDate', 'soldDate'] as const) {
    drafts.forEach((d, i) => {
      const md = d.partial[f];
      if (!md) return;
      let before: string | null = null;
      for (let j = i - 1; j >= 0 && !before; j--) before = drafts[j][f];
      let after: string | null = null;
      for (let j = i + 1; j < drafts.length && !after; j++) after = drafts[j][f];
      const resolved = resolveYear(md[0], md[1], before, after);
      if (resolved) d[f] = resolved;
      else drop(f);
    });
  }

  const cars = drafts.map(({ whatsNeeded, partial, ...d }): LedgerCar => {
    void partial; // resolved above; not part of a car
    const to = (d.soldTo ?? '').trim().toLowerCase();
    const state: CarState = d.soldDate
      ? 'sold'
      : to.startsWith('kept')
        ? 'kept'
        : to.startsWith('junked')
          ? 'junked'
          : (whatsNeeded ?? '').trim().toLowerCase().startsWith('in repair')
            ? 'in_repair'
            : 'in_stock';
    return { ...d, state, daysHeld: daysBetween(d.purchaseDate, d.soldDate) };
  });
  return { cars, drops };
}

export type OwnerFilter = 'Ty' | 'Suave' | 'all';

/** What the summaries need: a car without Sold To or the raw source, so the browser can run them too. */
export type CarFacts = Omit<LedgerCar, 'soldTo' | 'sourceRaw'>;

/** Drops the two server-only fields before a car reaches the browser or the model. */
export const toFacts = ({ soldTo: _soldTo, sourceRaw: _sourceRaw, ...c }: LedgerCar): CarFacts => {
  void _soldTo;
  void _sourceRaw;
  return c;
};

const forOwner = <T extends CarFacts>(cars: T[], owner: OwnerFilter): T[] => (owner === 'all' ? cars : cars.filter((c) => c.owner === owner));

/** Sold cars in a period (inclusive YYYY-MM-DD keys; omit for all time). */
export function soldIn<T extends CarFacts>(cars: T[], owner: OwnerFilter, from?: string, to?: string): T[] {
  return forOwner(cars, owner).filter(
    (c) => c.state === 'sold' && (!from || c.soldDate! >= from) && (!to || c.soldDate! <= to),
  );
}

export type SalesSummary = {
  sold: number;
  /** Sum of Ty's sheet profit over sales that have one. */
  profit: number;
  /** Sales left out of the profit because the sheet has no figure. */
  missingProfit: number;
  avgDaysHeld: number | null;
};

export function summarizeSales(sold: CarFacts[]): SalesSummary {
  const priced = sold.filter((c) => c.profit !== null);
  const held = sold.map((c) => c.daysHeld).filter((d): d is number => d !== null);
  return {
    sold: sold.length,
    profit: priced.reduce((s, c) => s + c.profit!, 0),
    missingProfit: sold.length - priced.length,
    avgDaysHeld: held.length ? held.reduce((s, d) => s + d, 0) / held.length : null,
  };
}

export type StockSummary = {
  /** Cars still owned: in stock or in repair. */
  count: number;
  /** Sum of Total Into Car over those that have one. */
  money: number;
  missingCost: number;
  noAskingPrice: number;
  inRepair: { count: number; money: number };
  kept: { count: number; money: number };
  junked: { count: number; money: number };
};

export function summarizeStock(cars: CarFacts[], owner: OwnerFilter): StockSummary {
  const mine = forOwner(cars, owner);
  const stock = mine.filter((c) => c.state === 'in_stock' || c.state === 'in_repair');
  const sum = (list: CarFacts[]) => ({ count: list.length, money: list.reduce((s, c) => s + (c.totalIntoCar ?? 0), 0) });
  return {
    count: stock.length,
    money: sum(stock).money,
    missingCost: stock.filter((c) => c.totalIntoCar === null).length,
    noAskingPrice: stock.filter((c) => c.askingPrice === null).length,
    inRepair: sum(stock.filter((c) => c.state === 'in_repair')),
    kept: sum(mine.filter((c) => c.state === 'kept')),
    junked: sum(mine.filter((c) => c.state === 'junked')),
  };
}

/** Rows whose sheet profit differs from sold − Total Into Car by $1 or more (trades, or old slips). */
export function profitDiffers(cars: CarFacts[], owner: OwnerFilter): { rows: number; differs: number } {
  const rows = forOwner(cars, owner).filter((c) => c.profit !== null && c.soldPrice !== null && c.totalIntoCar !== null);
  return { rows: rows.length, differs: rows.filter((c) => Math.abs(c.soldPrice! - c.totalIntoCar! - c.profit!) >= 1).length };
}

/**
 * Days a car still owned has been on the lot, as of a YYYY-MM-DD day. Days in
 * repair don't count: finished repairs (repairDays) and the current one
 * (since repairSince) come off. A car in repair on the sheet with no start in
 * the admin has no count, because its repair could have begun any day.
 */
export function daysOnLot(car: CarFacts, todayKey: string): number | null {
  if (car.state !== 'in_stock' && car.state !== 'in_repair') return null;
  if (car.state === 'in_repair' && !car.repairSince) return null;
  const owned = daysBetween(car.purchaseDate, todayKey);
  if (owned === null) return null;
  const paused = (car.repairDays ?? 0) + (car.repairSince ? daysBetween(car.repairSince, todayKey) ?? 0 : 0);
  return Math.max(0, owned - paused);
}

export type Period = 'this_month' | 'last_month' | 'last_30';

export type PeriodRange = { from: string; to: string; prevFrom: string; prevTo: string; label: string; prevLabel: string };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthStart = (key: string) => `${key.slice(0, 7)}-01`;
const monthEnd = (key: string) => addDaysKey(addDaysKey(monthStart(key), 32).slice(0, 8) + '01', -1);
const monthName = (key: string) => MONTHS[+key.slice(5, 7) - 1];

/**
 * A Home period and the one it is compared with, as inclusive YYYY-MM-DD keys.
 * This month runs to today and is compared with last month up to the same day
 * (cut to that month's last day), so a half month is never set against a whole one.
 */
export function periodRange(period: Period, todayKey: string): PeriodRange {
  if (period === 'last_30') {
    return {
      from: addDaysKey(todayKey, -29),
      to: todayKey,
      prevFrom: addDaysKey(todayKey, -59),
      prevTo: addDaysKey(todayKey, -30),
      label: 'Last 30 days',
      prevLabel: 'prior 30 days',
    };
  }
  const thisStart = monthStart(todayKey);
  const lastStart = monthStart(addDaysKey(thisStart, -1));
  if (period === 'last_month') {
    const beforeStart = monthStart(addDaysKey(lastStart, -1));
    return {
      from: lastStart,
      to: addDaysKey(thisStart, -1),
      prevFrom: beforeStart,
      prevTo: addDaysKey(lastStart, -1),
      label: monthName(lastStart),
      prevLabel: monthName(beforeStart),
    };
  }
  const sameDay = `${lastStart.slice(0, 8)}${todayKey.slice(8)}`;
  const lastEnd = monthEnd(lastStart);
  return {
    from: thisStart,
    to: todayKey,
    prevFrom: lastStart,
    prevTo: sameDay > lastEnd ? lastEnd : sameDay,
    label: monthName(thisStart),
    prevLabel: monthName(lastStart),
  };
}

/** Days from `from` to `to` inclusive. */
export function daysIn(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

/** Running profit by day across a period (index 0 = `from`); sales without a figure add nothing. */
export function cumulativeProfit(cars: CarFacts[], owner: OwnerFilter, from: string, to: string): number[] {
  const out = new Array(daysIn(from, to)).fill(0);
  for (const c of soldIn(cars, owner, from, to)) if (c.profit !== null) out[daysIn(from, c.soldDate!) - 1] += c.profit;
  for (let i = 1; i < out.length; i++) out[i] += out[i - 1];
  return out;
}
