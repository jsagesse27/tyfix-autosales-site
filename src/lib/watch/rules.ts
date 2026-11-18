// Watchtower: what is true about the lot and the leads, decided by rules,
// never by the model. Each rule returns events keyed once per subject (the
// key is claimed in `watch_events`), and fires only inside a window, so a
// key pruned after 120 days can never match again (Phase 3 Decision 7a).
// Pure, no app imports: `npm run check:watch`.
import { addDaysKey, nyDateKey, nyLocalToUtc } from '../ny-time.ts';
import { firstName, type PushPayload } from '../sweep-rules.ts';
import { soldIn, summarizeSales, summarizeStock, daysOnLot, type CarFacts } from '../ledger-rules.ts';
import { displayMake } from '../canon.ts';

export type Rule = 'age' | 'lead24' | 'followup' | 'noshow' | 'noprice' | 'unlisted' | 'floor';

/** One alert. `jason` is the copy for Ty's Jason bots: never a name, source, buyer or VIN (the Lot cut). */
export type WatchEvent = { rule: Rule; key: string; push: PushPayload; jason: string };

/** Lead rules push at any hour; the rest wait out quiet hours. */
export const LEAD_RULES: ReadonlySet<Rule> = new Set(['lead24', 'followup']);

export const AGE_STEPS = [30, 45, 60] as const;
const WINDOW_DAYS = 7;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Below the floor is checked only this long after purchase, which is under the 120-day prune. */
const FLOOR_MAX_DAYS = 90;
/** A sale with no price is chased only this long after the sale date. */
const NOPRICE_DAYS = 14;
const UNLISTED_AFTER = 3;

export type WatchVehicle = {
  stock_number: string | null;
  year: number | null;
  make: string | null;
  model: string | null;
  listing_status: string;
  price: number | null;
  sold_price: number | null;
  sold_date: string | null;
  purchase_date: string | null;
  created_at: string;
  photos: unknown[] | null;
};
export type WatchLead = {
  id: string;
  name: string | null;
  lead_type: string | null;
  status: string;
  created_at: string;
  next_follow_up_at: string | null;
  /** Any logged call, text or note. */
  touched: boolean;
};
export type WatchAppointment = { id: string; name: string | null; preferred_date: string; preferred_time: string; status: string };
export type Settings = { monthly_bar: number | null; profit_floor: number | null };

const name = (c: { year: string | number | null; make: string | null; model: string | null }) =>
  [c.year, c.make && displayMake(c.make), c.model].filter(Boolean).join(' ').slice(0, 40) || 'A car';
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const stockOf = (c: { stock: string | null; row: number }) => c.stock?.toUpperCase() ?? `row${c.row}`;
const owned = (c: CarFacts) => c.state === 'in_stock' || c.state === 'in_repair';
const inWindow = (since: number, start: number) => since >= start && since < start + WINDOW_DAYS * DAY;

export function agingEvents(cars: CarFacts[], todayKey: string): WatchEvent[] {
  const out: WatchEvent[] = [];
  for (const c of cars.filter(owned)) {
    const d = daysOnLot(c, todayKey);
    if (d === null) continue;
    // The highest step whose window holds today: day 30–36, 45–51, 60–66.
    const step = [...AGE_STEPS].reverse().find((s) => d >= s && d < s + WINDOW_DAYS);
    if (!step) continue;
    const who = c.owner === 'Ty' ? '' : ` (${c.owner}’s)`;
    out.push({
      rule: 'age',
      key: `age:${stockOf(c)}:${step}`,
      push: { title: `${step} days on the lot`, body: `${name(c)}${who} · ${d} days`, url: '/admin/inventory', tag: `age-${stockOf(c)}` },
      jason: `${name(c)}${who} has been on the lot ${d} days (passed ${step}).`,
    });
  }
  return out;
}

export function leadEvents(leads: WatchLead[], now: Date): WatchEvent[] {
  const out: WatchEvent[] = [];
  const t = now.getTime();
  for (const l of leads) {
    if (l.lead_type === 'subscriber') continue;
    if (l.status === 'new' && !l.touched && inWindow(t - Date.parse(l.created_at), DAY)) {
      out.push({
        rule: 'lead24',
        key: `lead24:${l.id}`,
        push: { title: 'Lead a day old, untouched', body: `${firstName(l.name)} has had no call or text yet.`, url: `/admin/leads?lead=${l.id}`, tag: `lead-${l.id}` },
        jason: 'A lead has gone a day with no call or text.',
      });
    }
    if (l.next_follow_up_at && !['sold', 'lost', 'closed'].includes(l.status)) {
      const due = Date.parse(l.next_follow_up_at);
      if (inWindow(t - due, DAY)) {
        out.push({
          rule: 'followup',
          key: `followup:${l.id}:${l.next_follow_up_at.slice(0, 10)}`,
          push: { title: 'Follow-up a day overdue', body: `${firstName(l.name)} was due ${nyDateKey(new Date(due))}.`, url: `/admin/leads?lead=${l.id}`, tag: `lead-${l.id}` },
          jason: 'A lead follow-up is a day overdue.',
        });
      }
    }
  }
  return out;
}

export function noShowEvents(appts: WatchAppointment[], now: Date): WatchEvent[] {
  const out: WatchEvent[] = [];
  for (const a of appts) {
    if (a.status !== 'pending' && a.status !== 'confirmed') continue;
    let start: number;
    try {
      start = nyLocalToUtc(a.preferred_date, a.preferred_time).getTime();
    } catch {
      continue; // unreadable time: no alert rather than a wrong one
    }
    if (!inWindow(now.getTime() - start, 2 * HOUR)) continue;
    out.push({
      rule: 'noshow',
      key: `noshow:${a.id}`,
      push: { title: 'No-show?', body: `${firstName(a.name)} · ${a.preferred_time}, still not marked.`, url: '/admin/appointments', tag: `appt-${a.id}` },
      jason: `An appointment at ${a.preferred_time} on ${a.preferred_date} is still not marked showed or missed.`,
    });
  }
  return out;
}

export function noPriceEvents(cars: CarFacts[] | null, vehicles: WatchVehicle[], todayKey: string): WatchEvent[] {
  const seen = new Set<string>();
  const out: WatchEvent[] = [];
  const add = (stock: string, label: string) => {
    if (seen.has(stock)) return;
    seen.add(stock);
    out.push({
      rule: 'noprice',
      key: `noprice:${stock}`,
      push: { title: 'Sold, no price', body: `${label} is marked sold with no sale figure.`, url: '/admin/inventory', tag: `noprice-${stock}` },
      jason: `${label} is marked sold with no sale figure.`,
    });
  };
  const recent = (d: string | null) => d !== null && d <= todayKey && days(d, todayKey) < NOPRICE_DAYS;
  for (const v of vehicles) {
    if (v.listing_status === 'sold' && v.sold_price === null && recent(v.sold_date)) add(v.stock_number?.toUpperCase() ?? v.created_at, name(v));
  }
  for (const c of cars ?? []) if (c.state === 'sold' && c.profit === null && recent(c.soldDate)) add(stockOf(c), name(c));
  return out;
}

export function unlistedEvents(vehicles: WatchVehicle[], todayKey: string, needsListing: (v: WatchVehicle) => boolean): WatchEvent[] {
  return vehicles
    .filter((v) => {
      const bought = v.purchase_date ?? nyDateKey(new Date(v.created_at));
      const d = days(bought, todayKey);
      return needsListing(v) && d >= UNLISTED_AFTER && d < UNLISTED_AFTER + WINDOW_DAYS;
    })
    .map((v) => {
      const stock = v.stock_number?.toUpperCase() ?? v.created_at;
      const why = !v.price && !v.photos?.length ? 'no price, no photos' : !v.price ? 'no price' : 'no photos';
      return {
        rule: 'unlisted' as const,
        key: `unlisted:${stock}`,
        push: { title: 'Bought, not listed', body: `${name(v)} · ${why}`, url: '/admin/inventory', tag: `unlisted-${stock}` },
        jason: `${name(v)} was bought ${UNLISTED_AFTER}+ days ago and is not on the site yet (${why}).`,
      };
    });
}

/** Asking price minus Total Into Car under the floor. The site price wins over the sheet's, as on Home. */
export function floorEvents(cars: CarFacts[], sitePrice: (stock: string) => number | null, floor: number | null, todayKey: string): WatchEvent[] {
  if (floor === null) return [];
  const out: WatchEvent[] = [];
  for (const c of cars.filter(owned)) {
    const d = daysOnLot(c, todayKey);
    const price = (c.stock && sitePrice(c.stock.toUpperCase())) || c.askingPrice;
    if (d === null || d > FLOOR_MAX_DAYS || !price || c.totalIntoCar === null) continue;
    const margin = price - c.totalIntoCar;
    if (margin >= floor) continue;
    out.push({
      rule: 'floor',
      key: `floor:${stockOf(c)}:${price}`,
      push: { title: 'Below the profit floor', body: `${name(c)} · $${margin.toLocaleString('en-US')} over cost at its price`, url: '/admin/inventory', tag: `floor-${stockOf(c)}` },
      jason: `${name(c)} is priced $${margin.toLocaleString('en-US')} over its cost, under the $${floor.toLocaleString('en-US')} floor.`,
    });
  }
  return out;
}

// ---------- Time ----------

const nyFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', weekday: 'short', hour: 'numeric' });

/** New York weekday (Mon…Sun) and hour (0–23). */
export function nyClock(now: Date): { weekday: string; hour: number } {
  const p = Object.fromEntries(nyFmt.formatToParts(now).map((x) => [x.type, x.value]));
  return { weekday: p.weekday, hour: Number(p.hour) };
}

/** 9 pm to 8 am New York: rule pushes wait, lead pushes don't. */
export const isQuietHour = (now: Date) => {
  const h = nyClock(now).hour;
  return h >= 21 || h < 8;
};

/** ISO week of a YYYY-MM-DD day, as YYYY-Www. */
export function isoWeek(key: string): string {
  const d = new Date(`${key}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Monday 0
  d.setUTCDate(d.getUTCDate() - dow + 3); // the week's Thursday decides its year
  const year = d.getUTCFullYear();
  const week = 1 + Math.floor((d.getTime() - Date.UTC(year, 0, 1)) / (7 * DAY));
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** The Monday brief is due from 8 am New York on Monday, that day only. */
export const weeklyDue = (now: Date) => {
  const c = nyClock(now);
  return c.weekday === 'Mon' && c.hour >= 8;
};

/** The monthly read is due from 8 am New York on the 1st, that day only. */
export const monthlyDue = (now: Date) => nyDateKey(now).endsWith('-01') && nyClock(now).hour >= 8;

/** What the season means for buying and selling (Ty's calendar). */
export function seasonNote(todayKey: string): string {
  const m = +todayKey.slice(5, 7);
  const d = +todayKey.slice(8, 10);
  if (m === 10) return 'October is liquidation month: move aging cars before the auctions fill up.';
  if (m === 11 || m === 12) return 'November and December auctions run cheap: a good time to buy.';
  if ((m === 1 && d >= 15) || m === 2) return 'Tax season: refund money brings buyers in, so have cars listed.';
  return '';
}

// ---------- Briefs ----------

export type WeeklyFacts = {
  week: string;
  from: string;
  to: string;
  sold: number;
  profit: number;
  missingProfit: number;
  prevSold: number;
  prevProfit: number;
  stockCount: number;
  stockMoney: number;
  aging: { car: string; days: number }[];
  leadsIn: number;
  avgHoursToContact: number | null;
  bestSource: { name: string; avgProfit: number; sales: number } | null;
  monthToDate: number;
  monthlyBar: number | null;
  season: string;
};

export type LeadFact = { lead_type: string | null; created_at: string; first_contact_at: string | null };

/** The Monday brief's facts: last full week (Mon–Sun), Ty's cars. Every number here; the model only words them. */
export function weeklyFacts(cars: CarFacts[], leads: LeadFact[], settings: Settings, now: Date): WeeklyFacts {
  const today = nyDateKey(now);
  const thisMonday = addDaysKey(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  const from = addDaysKey(thisMonday, -7);
  const to = addDaysKey(thisMonday, -1);
  const week = summarizeSales(soldIn(cars, 'Ty', from, to));
  const prev = summarizeSales(soldIn(cars, 'Ty', addDaysKey(from, -7), addDaysKey(from, -1)));
  const stock = summarizeStock(cars, 'Ty');
  const aging = cars
    .filter((c) => c.owner === 'Ty' && owned(c))
    .map((c) => ({ car: name(c), days: daysOnLot(c, today) }))
    .filter((a): a is { car: string; days: number } => a.days !== null)
    .sort((a, b) => b.days - a.days)
    .slice(0, 5);

  const inWeek = leads.filter((l) => {
    const d = nyDateKey(new Date(l.created_at));
    return l.lead_type !== 'subscriber' && d >= from && d <= to;
  });
  const hours = inWeek.filter((l) => l.first_contact_at).map((l) => (Date.parse(l.first_contact_at!) - Date.parse(l.created_at)) / HOUR);

  const groups = new Map<string, CarFacts[]>();
  for (const c of soldIn(cars, 'Ty', addDaysKey(today, -90), today)) {
    if (c.profit === null || !c.source) continue;
    groups.set(c.source, [...(groups.get(c.source) ?? []), c]);
  }
  const best = [...groups]
    .filter(([, g]) => g.length >= 3)
    .map(([n, g]) => ({ name: n, avgProfit: Math.round(g.reduce((s, c) => s + c.profit!, 0) / g.length), sales: g.length }))
    .sort((a, b) => b.avgProfit - a.avgProfit)[0];

  return {
    week: isoWeek(from),
    from,
    to,
    sold: week.sold,
    profit: week.profit,
    missingProfit: week.missingProfit,
    prevSold: prev.sold,
    prevProfit: prev.profit,
    stockCount: stock.count,
    stockMoney: stock.money,
    aging,
    leadsIn: inWeek.length,
    avgHoursToContact: hours.length ? Math.round((hours.reduce((a, b) => a + b, 0) / hours.length) * 10) / 10 : null,
    bestSource: best ?? null,
    monthToDate: summarizeSales(soldIn(cars, 'Ty', `${today.slice(0, 7)}-01`, today)).profit,
    monthlyBar: settings.monthly_bar,
    season: seasonNote(today),
  };
}

export type MonthlyFacts = {
  month: string;
  sold: number;
  profit: number;
  missingProfit: number;
  avgPerCar: number | null;
  monthlyBar: number | null;
  profitFloor: number | null;
};

/** The monthly read: last month against Ty's bar and floor. */
export function monthlyFacts(cars: CarFacts[], settings: Settings, now: Date): MonthlyFacts {
  const today = nyDateKey(now);
  const to = addDaysKey(`${today.slice(0, 7)}-01`, -1);
  const from = `${to.slice(0, 7)}-01`;
  const s = summarizeSales(soldIn(cars, 'Ty', from, to));
  const priced = s.sold - s.missingProfit;
  return {
    month: to.slice(0, 7),
    sold: s.sold,
    profit: s.profit,
    missingProfit: s.missingProfit,
    avgPerCar: priced ? Math.round(s.profit / priced) : null,
    monthlyBar: settings.monthly_bar,
    profitFloor: settings.profit_floor,
  };
}

/** Every number in a text by value: "$1,200" → 1200, and "02" in "2026-11-02" → 2, so "November 2" matches it. */
const numbersIn = (s: string) => new Set((s.match(/\d[\d,]*(\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,/g, ''))));

/** True when the reworded brief states no number the rules' template doesn't. The guard against invented figures. */
export function keepsNumbers(template: string, reworded: string): boolean {
  const allowed = numbersIn(template);
  return [...numbersIn(reworded)].every((n) => allowed.has(n));
}

const $ = (n: number) =>`${n < 0 ? '−' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
const SET_BAR = 'Set your monthly bar in Settings.';
const SET_FLOOR = 'Set your profit floor in Settings.';

/** The brief in plain sentences, with no model. Also the fallback when the model fails. */
export function weeklyTemplate(f: WeeklyFacts, forJason = false): string {
  const lines = [
    `Last week (${f.from} to ${f.to}): ${f.sold} sold for ${$(f.profit)} profit, against ${f.prevSold} and ${$(f.prevProfit)} the week before.${f.missingProfit ? ` ${f.missingProfit} sale${f.missingProfit > 1 ? 's have' : ' has'} no profit figure yet.` : ''}`,
    `${f.stockCount} cars in stock, ${$(f.stockMoney)} in them.${f.aging.length ? ` Oldest: ${f.aging.map((a) => `${a.car} ${a.days}d`).join(', ')}.` : ''}`,
    `${f.leadsIn} lead${f.leadsIn === 1 ? '' : 's'} came in${f.avgHoursToContact === null ? '.' : `; first call or text took ${f.avgHoursToContact} hours on average.`}`,
    // The Jason copy leaves out sources (the Lot cut).
    !forJason && f.bestSource ? `Best source over 90 days: ${f.bestSource.name}, ${$(f.bestSource.avgProfit)} a car over ${f.bestSource.sales} sales.` : '',
    f.monthlyBar === null ? `${$(f.monthToDate)} profit this month so far. ${SET_BAR}` : `${$(f.monthToDate)} of the ${$(f.monthlyBar)} monthly bar so far.`,
    f.season,
  ];
  return lines.filter(Boolean).join('\n');
}

/** The line a brief opens with when Ty's sheet was down and the saved copy was used; empty otherwise. */
export function staleNote(readAt: string | null): string {
  if (!readAt) return '';
  const day = new Date(readAt).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
  return `Numbers as of ${day}: Ty's sheet couldn't be read, so this uses the last saved copy. Check Home now for live numbers.\n`;
}

export function monthlyTemplate(f: MonthlyFacts): string {
  return [
    `${f.month}: ${f.sold} sold, ${$(f.profit)} profit.${f.missingProfit ? ` ${f.missingProfit} sale${f.missingProfit > 1 ? 's have' : ' has'} no figure.` : ''}`,
    f.monthlyBar === null ? SET_BAR : `${f.profit >= f.monthlyBar ? 'Cleared' : 'Missed'} the ${$(f.monthlyBar)} bar by ${$(Math.abs(f.profit - f.monthlyBar))}.`,
    f.profitFloor === null ? SET_FLOOR : f.avgPerCar === null ? '' : `${$(f.avgPerCar)} a car against the ${$(f.profitFloor)} floor.`,
  ]
    .filter(Boolean)
    .join('\n');
}
