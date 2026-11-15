// Ask's engine. The model never writes SQL: it fills in a lookup (filter,
// group, measure, sort) and this runs it in memory over the cars on Ty's
// sheet and a stripped list of leads. About 200 cars and a few hundred
// leads, so it is instant. Read-only by construction.
// Pure, no app imports: `npm run check:ask`.
import { z } from 'zod';
import { canonMake, canonSource } from '../canon.ts';
import { nyDateKey } from '../ny-time.ts';
import type { CarFacts } from '../ledger-rules.ts';

// ---------- The two datasets ----------

export const CAR_FIELDS = [
  'stock', 'year', 'make', 'model', 'owner', 'source', 'state', 'purchaseMonth', 'soldMonth',
  'cost', 'askingPrice', 'soldPrice', 'profit', 'daysOnLot', 'priceBand',
] as const;
export const LEAD_FIELDS = [
  'type', 'status', 'createdMonth', 'weekday', 'carMake', 'carModel', 'hoursToFirstContact', 'lostReason',
] as const;
const ALL_FIELDS = [...CAR_FIELDS, ...LEAD_FIELDS] as const;
type Field = (typeof ALL_FIELDS)[number];

const NUMERIC = new Set<Field>(['year', 'cost', 'askingPrice', 'soldPrice', 'profit', 'daysOnLot', 'hoursToFirstContact']);
/** Fields matched through canon.ts, so "Chevy" finds Chevrolet and "Adesa li" finds Adesa. */
const CANON: Partial<Record<Field, (v: string) => string>> = {
  make: canonMake,
  carMake: canonMake,
  source: (v) => (canonSource(v) ?? '').toLowerCase(),
};

type Value = string | number | null;
export type AskRecord = Record<string, Value>;

const PRICE_BANDS: [number, string][] = [[3000, 'under $3k'], [5000, '$3–5k'], [8000, '$5–8k']];
export function priceBand(price: number | null): string | null {
  if (price === null) return null;
  return PRICE_BANDS.find(([max]) => price < max)?.[1] ?? '$8k+';
}

/**
 * Sheet cars as Ask sees them. Takes CarFacts, so Sold To and the raw source
 * cannot be passed in. daysOnLot is purchase to sale for sold cars, purchase
 * to today for cars still owned.
 */
export function toAskCars(cars: CarFacts[], todayKey: string): AskRecord[] {
  const days = (a: string | null, b: string | null) =>
    a && b && b >= a ? Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000) : null;
  return cars.map((c) => {
    const owned = c.state === 'in_stock' || c.state === 'in_repair';
    return {
      stock: c.stock,
      year: c.year && /^\d{4}$/.test(c.year.trim()) ? Number(c.year) : null,
      make: c.make || null,
      model: c.model,
      owner: c.owner,
      source: c.source,
      state: c.state,
      purchaseMonth: c.purchaseDate?.slice(0, 7) ?? null,
      soldMonth: c.soldDate?.slice(0, 7) ?? null,
      cost: c.totalIntoCar,
      askingPrice: c.askingPrice,
      soldPrice: c.soldPrice,
      profit: c.profit,
      daysOnLot: c.state === 'sold' ? c.daysHeld : owned ? days(c.purchaseDate, todayKey) : null,
      priceBand: priceBand(c.state === 'sold' ? c.soldPrice : c.askingPrice),
    };
  });
}

/** A lead row with only the named columns Ask may see. No name, phone, email, message, notes or extra data. */
export type LeadRow = {
  lead_type: string | null;
  status: string;
  created_at: string;
  lost_reason: string | null;
  vehicle: { make: string | null; model: string | null } | { make: string | null; model: string | null }[] | null;
  activity: { kind: string; created_at: string }[] | null;
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Leads as Ask sees them. Newsletter sign-ups are not sales leads and are left out. */
export function toAskLeads(rows: LeadRow[]): AskRecord[] {
  return rows
    .filter((l) => l.lead_type !== 'subscriber')
    .map((l) => {
      const v = Array.isArray(l.vehicle) ? l.vehicle[0] : l.vehicle;
      const created = Date.parse(l.created_at);
      const day = nyDateKey(new Date(created));
      const first = (l.activity ?? [])
        .filter((a) => a.kind === 'call' || a.kind === 'text')
        .map((a) => Date.parse(a.created_at))
        .sort((a, b) => a - b)[0];
      return {
        type: l.lead_type ?? 'inquiry',
        status: l.status,
        createdMonth: day.slice(0, 7),
        weekday: WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()],
        carMake: v?.make ? canonMake(v.make) : null,
        carModel: v?.model ?? null,
        hoursToFirstContact: first === undefined ? null : Math.round(((first - created) / 3_600_000) * 10) / 10,
        lostReason: l.lost_reason ? l.lost_reason.slice(0, 80) : null,
      };
    });
}

// ---------- The lookup ----------

const fieldEnum = z.enum(ALL_FIELDS);

export const lookupSchema = z.object({
  dataset: z.enum(['cars', 'leads']).describe('cars = every car on Ty’s intake sheet; leads = website, chatbot and trade-in leads'),
  owner: z
    .enum(['Ty', 'Suave', 'all'])
    .optional()
    .describe('cars only: whose cars. Leave out for Ty’s; "all" only when the question asks for both'),
  filters: z
    .array(
      z.object({
        field: fieldEnum,
        op: z.enum(['equals', 'in', 'range', 'before', 'after']),
        value: z.string().optional().describe('equals, before, after: one value. Months as YYYY-MM'),
        values: z.array(z.string()).max(30).optional().describe('in: the allowed values'),
        min: z.string().optional().describe('range: lowest value, inclusive'),
        max: z.string().optional().describe('range: highest value, inclusive'),
      }),
    )
    .max(8)
    .optional(),
  groupBy: z.array(fieldEnum).max(2).optional().describe('Up to two fields to group by'),
  measure: z
    .object({
      fn: z.enum(['count', 'sum', 'avg', 'median', 'min', 'max']),
      field: fieldEnum.optional().describe('The numeric field; not needed for count'),
    })
    .optional()
    .describe('What to compute per group. Leave out both measure and groupBy to list matching records'),
  minCount: z.number().int().min(1).max(50).optional().describe('Drop groups with fewer records than this'),
  sort: z
    .object({ by: z.union([fieldEnum, z.literal('value')]), dir: z.enum(['asc', 'desc']) })
    .optional()
    .describe('"value" sorts by the measure'),
  limit: z.number().int().min(1).max(50).optional(),
});
export type Lookup = z.infer<typeof lookupSchema>;

export class LookupError extends Error {}

export type LookupResult = { columns: string[]; rows: Value[][]; note: string };

const LABEL: Record<string, string> = {
  cost: 'total into car', askingPrice: 'asking price', soldPrice: 'sold price', daysOnLot: 'days on lot',
  hoursToFirstContact: 'hours to first contact', purchaseMonth: 'purchase month', soldMonth: 'sold month',
  createdMonth: 'month', priceBand: 'price band', carMake: 'make', carModel: 'model', lostReason: 'lost reason',
};
const label = (f: string) => LABEL[f] ?? f;
const round = (n: number) => Math.round(n * 100) / 100;

function asNumber(field: Field, v: string | undefined): number {
  const n = Number(v);
  if (v === undefined || v.trim() === '' || !Number.isFinite(n)) throw new LookupError(`"${v}" is not a number for ${label(field)}.`);
  return n;
}

function matches(rec: AskRecord, f: NonNullable<Lookup['filters']>[number]): boolean {
  const field = f.field as Field;
  const raw = rec[field];
  if (raw === null || raw === undefined) return false;
  if (NUMERIC.has(field)) {
    const n = raw as number;
    if (f.op === 'equals') return n === asNumber(field, f.value);
    if (f.op === 'in') return (f.values ?? []).some((v) => n === asNumber(field, v));
    if (f.op === 'before') return n < asNumber(field, f.value);
    if (f.op === 'after') return n > asNumber(field, f.value);
    return (f.min === undefined || n >= asNumber(field, f.min)) && (f.max === undefined || n <= asNumber(field, f.max));
  }
  const fold = (v: string) => (CANON[field] ?? ((x: string) => x.trim().toLowerCase()))(v);
  const s = fold(String(raw));
  if (f.op === 'equals') return s === fold(f.value ?? '');
  if (f.op === 'in') return (f.values ?? []).some((v) => s === fold(v));
  // Text order: months (YYYY-MM) compare correctly as strings.
  if (f.op === 'before') return s < fold(f.value ?? '');
  if (f.op === 'after') return s > fold(f.value ?? '');
  return (f.min === undefined || s >= fold(f.min)) && (f.max === undefined || s <= fold(f.max));
}

function compute(fn: string, values: number[]): number | null {
  if (!values.length) return null;
  if (fn === 'sum') return round(values.reduce((a, b) => a + b, 0));
  if (fn === 'avg') return round(values.reduce((a, b) => a + b, 0) / values.length);
  if (fn === 'min') return Math.min(...values);
  if (fn === 'max') return Math.max(...values);
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return round(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
}

const HARD_LIMIT = 50;

/** Runs a lookup. Throws LookupError for anything outside the vocabulary, which Ask turns into "can't answer that yet". */
export function runLookup(input: unknown, data: { cars: AskRecord[]; leads: AskRecord[] }): LookupResult {
  const parsed = lookupSchema.safeParse(input);
  if (!parsed.success) throw new LookupError(`Not a lookup I can run: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
  const spec = parsed.data;
  const allowed = new Set<string>(spec.dataset === 'cars' ? CAR_FIELDS : LEAD_FIELDS);
  const used = [
    ...(spec.filters ?? []).map((f) => f.field),
    ...(spec.groupBy ?? []),
    ...(spec.measure?.field ? [spec.measure.field] : []),
    ...(spec.sort && spec.sort.by !== 'value' ? [spec.sort.by] : []),
  ];
  const wrong = used.filter((f) => !allowed.has(f));
  if (wrong.length) throw new LookupError(`${spec.dataset} has no field ${wrong.map(label).join(', ')}.`);
  const fn = spec.measure?.fn ?? 'count';
  const mField = spec.measure?.field as Field | undefined;
  if (fn !== 'count' && (!mField || !NUMERIC.has(mField))) throw new LookupError(`${fn} needs a numeric field.`);

  const notes: string[] = [];
  let recs = spec.dataset === 'cars' ? data.cars : data.leads;
  if (spec.dataset === 'cars') {
    const owner = spec.owner ?? 'Ty';
    if (owner !== 'all') recs = recs.filter((r) => r.owner === owner);
    notes.push(owner === 'all' ? 'Both owners.' : `${owner}’s cars only.`);
  }
  for (const f of spec.filters ?? []) recs = recs.filter((r) => matches(r, f));

  const limit = Math.min(spec.limit ?? HARD_LIMIT, HARD_LIMIT);
  const dir = spec.sort?.dir === 'asc' ? 1 : -1;
  const cmp = (a: Value, b: Value) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : (a < b ? -1 : a > b ? 1 : 0) * dir);

  // No measure and no grouping: list the matching records.
  if (!spec.measure && !spec.groupBy?.length) {
    const columns = [...allowed];
    const by = spec.sort?.by && spec.sort.by !== 'value' ? spec.sort.by : null;
    const sorted = by ? [...recs].sort((a, b) => cmp(a[by], b[by])) : recs;
    if (sorted.length > limit) notes.push(`Showing ${limit} of ${sorted.length}.`);
    return { columns: columns.map(label), rows: sorted.slice(0, limit).map((r) => columns.map((c) => r[c] ?? null)), note: notes.join(' ') };
  }

  const groupBy = (spec.groupBy ?? []) as Field[];
  const groups = new Map<string, { key: Value[]; recs: AskRecord[] }>();
  for (const r of recs) {
    const key = groupBy.map((g) => r[g] ?? null);
    const id = JSON.stringify(key);
    const g = groups.get(id) ?? { key, recs: [] };
    g.recs.push(r);
    groups.set(id, g);
  }
  if (!groupBy.length && !groups.size) groups.set('[]', { key: [], recs: [] });

  let missing = 0;
  let rows = [...groups.values()].map((g) => {
    if (fn === 'count') return { key: g.key, value: g.recs.length as Value, n: g.recs.length };
    const nums = g.recs.map((r) => r[mField!]).filter((v): v is number => typeof v === 'number');
    missing += g.recs.length - nums.length;
    return { key: g.key, value: compute(fn, nums), n: nums.length };
  });
  if (missing) notes.push(`${missing} record${missing > 1 ? 's have' : ' has'} no ${label(mField!)} figure and ${missing > 1 ? 'are' : 'is'} left out of it.`);
  if (spec.minCount) {
    const before = rows.length;
    rows = rows.filter((r) => r.n >= spec.minCount!);
    if (before > rows.length) notes.push(`${before - rows.length} group${before - rows.length > 1 ? 's' : ''} with fewer than ${spec.minCount} left out.`);
  }
  const by = spec.sort?.by ?? 'value';
  const idx = groupBy.indexOf(by as Field);
  rows.sort((a, b) => (by === 'value' || idx < 0 ? cmp(a.value, b.value) : cmp(a.key[idx], b.key[idx])));
  if (rows.length > limit) notes.push(`Showing ${limit} of ${rows.length} groups.`);

  const measureLabel = fn === 'count' ? 'count' : `${fn} of ${label(mField!)}`;
  const columns = [...groupBy.map(label), measureLabel, ...(fn === 'count' ? [] : ['records'])];
  return {
    columns,
    rows: rows.slice(0, limit).map((r) => [...r.key, r.value, ...(fn === 'count' ? [] : [r.n])]),
    note: notes.join(' '),
  };
}

/** The vocabulary in words, for the list_fields tool and the system prompt. */
export const VOCABULARY = `cars (one per car on Ty's intake sheet): stock, year, make (canonical, lowercase), model, owner (Ty or Suave), source (Adesa, Nepa, Mike wholesale, John wholesale, Sonny, Staten Island wholesale, Police auction, IG client, Facebook Marketplace, Tow, Other, or a name not yet grouped), state (in_stock, in_repair, sold, kept, junked), purchaseMonth and soldMonth (YYYY-MM, New York), cost (total into car, $), askingPrice, soldPrice, profit (Ty's sheet profit, $), daysOnLot (purchase to sale, or to today if still owned), priceBand (under $3k, $3–5k, $5–8k, $8k+; sold price for sold cars, asking price otherwise).
leads (sales leads; newsletter sign-ups excluded): type (inquiry, chatbot, trade-in, autoconnect), status (new, contacted, appointment, showed, sold, lost, closed), createdMonth (YYYY-MM), weekday, carMake and carModel (the car on the site they asked about), hoursToFirstContact (to the first logged call or text), lostReason.
Measures: count, sum, avg, median, min, max of a numeric field. Filters: equals, in, range, before, after. Group by up to two fields; limit at most 50.`;
