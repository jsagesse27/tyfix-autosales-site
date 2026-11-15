// src/lib/watch/rules.selfcheck.mts — `npm run check:watch`
import assert from 'node:assert/strict';
import {
  agingEvents, leadEvents, noShowEvents, noPriceEvents, unlistedEvents, floorEvents,
  isQuietHour, weeklyDue, monthlyDue, isoWeek, seasonNote, weeklyFacts, monthlyFacts,
  weeklyTemplate, monthlyTemplate, keepsNumbers, staleNote, type WatchLead, type WatchVehicle,
} from './rules.ts';
import { needsListing } from '../listing.ts';
import type { CarFacts } from '../ledger-rules.ts';

const car = (o: Partial<CarFacts> = {}): CarFacts => ({
  row: 2, stock: 'TF-001', year: '2015', make: 'honda', model: 'civic', owner: 'Ty', source: 'Adesa',
  purchaseDate: '2026-10-01', totalIntoCar: 3000, askingPrice: 4500, soldPrice: null, soldDate: null,
  profit: null, state: 'in_stock', daysHeld: null, ...o,
});
const at = (key: string) => key; // readability: a New York day

// ---------- Aging: once per step, only inside the step's 7-day window ----------
const aged = (d: number) => agingEvents([car()], at(new Date(Date.UTC(2026, 9, 1 + d)).toISOString().slice(0, 10)));
assert.equal(aged(29).length, 0, 'not before 30');
assert.deepEqual(aged(30).map((e) => e.key), ['age:TF-001:30']);
assert.deepEqual(aged(36).map((e) => e.key), ['age:TF-001:30'], 'same key all week, so it fires once');
assert.equal(aged(37).length, 0, 'outside the window');
assert.deepEqual(aged(45).map((e) => e.key), ['age:TF-001:45']);
assert.deepEqual(aged(60).map((e) => e.key), ['age:TF-001:60']);
assert.equal(aged(67).length, 0);
assert.equal(aged(200).length, 0, 'a pruned key can never re-fire');
assert.equal(agingEvents([car({ state: 'sold', soldDate: '2026-11-01' })], '2026-11-01').length, 0);
assert.match(agingEvents([car({ owner: 'Suave' })], '2026-10-31')[0].push.body, /Suave’s/);
assert.equal(agingEvents([car()], '2026-10-31')[0].push.body, '2015 Honda civic · 30 days');

// ---------- Leads ----------
const created = Date.parse('2026-11-10T15:00:00Z');
const lead = (o: Partial<WatchLead> = {}): WatchLead => ({
  id: 'L1', name: 'Maria Lopez', lead_type: 'inquiry', status: 'new', created_at: new Date(created).toISOString(),
  next_follow_up_at: null, touched: false, ...o,
});
const after = (ms: number) => new Date(created + ms);
const H = 3_600_000;
assert.equal(leadEvents([lead()], after(23.9 * H)).length, 0);
assert.deepEqual(leadEvents([lead()], after(24 * H)).map((e) => e.key), ['lead24:L1']);
assert.equal(leadEvents([lead()], after(8 * 24 * H)).length, 0, 'outside the window');
assert.equal(leadEvents([lead({ touched: true })], after(25 * H)).length, 0);
assert.equal(leadEvents([lead({ status: 'contacted' })], after(25 * H)).length, 0);
assert.equal(leadEvents([lead({ lead_type: 'subscriber' })], after(25 * H)).length, 0, 'never a newsletter sign-up');
assert.equal(leadEvents([lead()], after(25 * H))[0].push.body, 'Maria has had no call or text yet.', 'first name only');

const due = '2026-11-11T14:00:00.000Z';
const fu = lead({ status: 'contacted', next_follow_up_at: due, touched: true });
const fromDue = (h: number) => new Date(Date.parse(due) + h * H);
assert.equal(leadEvents([fu], fromDue(23)).length, 0);
assert.deepEqual(leadEvents([fu], fromDue(24)).map((e) => e.key), ['followup:L1:2026-11-11']);
assert.equal(leadEvents([fu], fromDue(24 * 8)).length, 0);
assert.equal(leadEvents([{ ...fu, status: 'lost' }], fromDue(30)).length, 0);
assert.equal(leadEvents([{ ...fu, lead_type: 'subscriber' }], fromDue(30)).length, 0);

// ---------- No-show: 2 hours after the New York time ----------
const appt = { id: 'A1', name: 'Dee', preferred_date: '2026-11-12', preferred_time: '10:00 AM', status: 'confirmed' };
// 10:00 New York (EST) = 15:00 UTC.
assert.equal(noShowEvents([appt], new Date('2026-11-12T16:59:00Z')).length, 0);
assert.deepEqual(noShowEvents([appt], new Date('2026-11-12T17:00:00Z')).map((e) => e.key), ['noshow:A1']);
assert.equal(noShowEvents([{ ...appt, status: 'showed' }], new Date('2026-11-12T18:00:00Z')).length, 0);
assert.equal(noShowEvents([{ ...appt, preferred_time: 'noonish' }], new Date('2026-11-12T18:00:00Z')).length, 0);
assert.equal(noShowEvents([appt], new Date('2026-11-20T18:00:00Z')).length, 0, 'outside the window');

// ---------- Sold, no price: only within 14 days of the sale ----------
const v = (o: Partial<WatchVehicle> = {}): WatchVehicle => ({
  stock_number: 'TF-009', year: 2014, make: 'Toyota', model: 'Camry', listing_status: 'hidden', price: null,
  sold_price: null, sold_date: null, purchase_date: '2026-11-01', created_at: '2026-11-01T15:00:00Z', photos: [], ...o,
});
assert.deepEqual(noPriceEvents(null, [v({ listing_status: 'sold', sold_date: '2026-11-10' })], '2026-11-13').map((e) => e.key), ['noprice:TF-009']);
assert.equal(noPriceEvents(null, [v({ listing_status: 'sold', sold_date: '2026-10-01' })], '2026-11-13').length, 0, 'outside the window');
assert.equal(noPriceEvents(null, [v({ listing_status: 'sold', sold_date: null })], '2026-11-13').length, 0, 'no date, no window, no alert');
assert.equal(noPriceEvents(null, [v({ listing_status: 'sold', sold_date: '2026-11-10', sold_price: 5000 })], '2026-11-13').length, 0);
const sheetSold = car({ stock: 'tf-009', state: 'sold', soldDate: '2026-11-11', profit: null });
assert.equal(
  noPriceEvents([sheetSold], [v({ listing_status: 'sold', sold_date: '2026-11-10' })], '2026-11-13').length, 1,
  'the same car from the sheet and the site is one alert',
);

// ---------- Bought, not listed: day 3 to day 9 ----------
const unl = (today: string, o: Partial<WatchVehicle> = {}) => unlistedEvents([v(o)], today, needsListing);
assert.equal(unl('2026-11-03').length, 0);
assert.deepEqual(unl('2026-11-04').map((e) => e.key), ['unlisted:TF-009']);
assert.equal(unl('2026-11-04')[0].push.body, '2014 Toyota Camry · no price, no photos');
assert.equal(unl('2026-11-11').length, 0, 'outside the window');
assert.equal(unl('2026-11-04', { price: 5000, photos: [{}] }).length, 0);
assert.equal(unl('2026-11-04', { listing_status: 'active' }).length, 0);

// ---------- Below the floor: re-keys when the price changes ----------
const none = () => null;
assert.equal(floorEvents([car()], none, null, '2026-11-01').length, 0, 'no floor set, no alert');
assert.equal(floorEvents([car()], none, 1000, '2026-11-01').length, 0, '$1,500 over cost clears a $1,000 floor');
assert.deepEqual(floorEvents([car()], none, 2000, '2026-11-01').map((e) => e.key), ['floor:TF-001:4500']);
assert.deepEqual(floorEvents([car()], () => 4200, 2000, '2026-11-01').map((e) => e.key), ['floor:TF-001:4200'], 'site price wins, new key');
assert.equal(floorEvents([car()], none, 2000, '2027-01-15').length, 0, 'past 90 days on the lot');
assert.equal(floorEvents([car({ state: 'sold', soldDate: '2026-10-20' })], none, 2000, '2026-11-01').length, 0);

// ---------- Quiet hours (EST in November: New York = UTC − 5) ----------
assert.equal(isQuietHour(new Date('2026-11-13T01:59:00Z')), false, '20:59 New York');
assert.equal(isQuietHour(new Date('2026-11-13T02:00:00Z')), true, '21:00 New York');
assert.equal(isQuietHour(new Date('2026-11-13T12:59:00Z')), true, '07:59 New York');
assert.equal(isQuietHour(new Date('2026-11-13T13:00:00Z')), false, '08:00 New York');
assert.equal(isQuietHour(new Date('2026-07-13T12:00:00Z')), false, '08:00 New York in summer (EDT)');

// ---------- The Monday trigger across both 2026 clock changes ----------
// Clocks fell back Sunday 2026-11-01: Monday 8 am EST is 13:00 UTC.
assert.equal(weeklyDue(new Date('2026-11-02T12:59:00Z')), false);
assert.equal(weeklyDue(new Date('2026-11-02T13:00:00Z')), true);
// Clocks sprang forward Sunday 2026-03-08: Monday 8 am EDT is 12:00 UTC.
assert.equal(weeklyDue(new Date('2026-03-09T11:59:00Z')), false);
assert.equal(weeklyDue(new Date('2026-03-09T12:00:00Z')), true);
assert.equal(weeklyDue(new Date('2026-11-03T13:00:00Z')), false, 'Tuesday');
assert.equal(weeklyDue(new Date('2026-11-03T04:30:00Z')), true, "Monday 23:30 New York is Tuesday in UTC: New York's weekday decides");
assert.equal(weeklyDue(new Date('2026-11-02T04:30:00Z')), false, 'Sunday 23:30 New York is Monday in UTC: not due');
assert.equal(monthlyDue(new Date('2026-12-01T13:00:00Z')), true);
assert.equal(monthlyDue(new Date('2026-12-01T12:59:00Z')), false);
assert.equal(monthlyDue(new Date('2026-12-02T13:00:00Z')), false);
assert.equal(isoWeek('2026-01-01'), '2026-W01');
assert.equal(isoWeek('2021-01-03'), '2020-W53');
assert.equal(isoWeek('2024-12-30'), '2025-W01');
assert.equal(isoWeek('2026-11-09'), '2026-W46');

// ---------- Season notes ----------
assert.match(seasonNote('2026-10-05'), /liquidation/);
assert.match(seasonNote('2026-11-20'), /cheap/);
assert.match(seasonNote('2026-12-20'), /cheap/);
assert.equal(seasonNote('2026-01-10'), '');
assert.match(seasonNote('2026-01-20'), /Tax season/);
assert.match(seasonNote('2026-02-10'), /Tax season/);
assert.equal(seasonNote('2026-06-10'), '');

// ---------- The Monday brief and the monthly read ----------
const ledger: CarFacts[] = [
  car({ stock: 'TF-1', state: 'sold', soldDate: '2026-11-03', profit: 1200, source: 'Nepa' }),
  car({ stock: 'TF-2', state: 'sold', soldDate: '2026-11-05', profit: 800, source: 'Nepa' }),
  car({ stock: 'TF-3', state: 'sold', soldDate: '2026-11-06', profit: null, source: 'Nepa' }),
  car({ stock: 'TF-4', state: 'sold', soldDate: '2026-10-28', profit: 500, source: 'Nepa' }),
  car({ stock: 'TF-5', state: 'sold', soldDate: '2026-10-20', profit: 4000, source: 'Adesa' }),
  car({ stock: 'TF-6', purchaseDate: '2026-09-01' }),
  car({ stock: 'TF-7', owner: 'Suave', state: 'sold', soldDate: '2026-11-04', profit: 9000 }),
];
const monday = new Date('2026-11-09T14:00:00Z');
const leadFacts = [
  { lead_type: 'inquiry', created_at: '2026-11-03T15:00:00Z', first_contact_at: '2026-11-03T17:00:00Z' },
  { lead_type: 'chatbot', created_at: '2026-11-04T15:00:00Z', first_contact_at: null },
  { lead_type: 'subscriber', created_at: '2026-11-04T15:00:00Z', first_contact_at: null },
];
const wf = weeklyFacts(ledger, leadFacts, { monthly_bar: null, profit_floor: null }, monday);
assert.equal(wf.week, '2026-W45');
assert.deepEqual([wf.from, wf.to], ['2026-11-02', '2026-11-08']);
assert.deepEqual([wf.sold, wf.profit, wf.missingProfit], [3, 2000, 1], "Ty's only: Suave's sale is not in it");
assert.deepEqual([wf.prevSold, wf.prevProfit], [1, 500]);
assert.equal(wf.leadsIn, 2, 'sign-ups are not leads');
assert.equal(wf.avgHoursToContact, 2);
assert.deepEqual(wf.bestSource, { name: 'Nepa', avgProfit: 833, sales: 3 }, 'Adesa has one sale: under 3 is left out');
assert.equal(wf.aging[0].days, 69);
assert.equal(wf.monthToDate, 2000);
assert.match(weeklyTemplate(wf), /Set your monthly bar in Settings/);
assert.match(weeklyTemplate({ ...wf, monthlyBar: 10000 }), /\$2,000 of the \$10,000 monthly bar/);
assert.match(weeklyTemplate(wf), /Best source over 90 days: Nepa/);

// The Jason copy: no source, buyer or VIN (the Lot cut).
const jasonBrief = weeklyTemplate(wf, true);
for (const banned of ['Nepa', 'Adesa', 'source', 'Sold To', 'VIN']) assert.ok(!jasonBrief.includes(banned), banned);
const allEvents = [
  ...agingEvents([car()], '2026-10-31'), ...leadEvents([lead()], after(25 * H)), ...noShowEvents([appt], new Date('2026-11-12T17:30:00Z')),
  ...noPriceEvents(null, [v({ listing_status: 'sold', sold_date: '2026-11-10' })], '2026-11-13'), ...unl('2026-11-04'),
  ...floorEvents([car()], none, 2000, '2026-11-01'),
];
assert.equal(new Set(allEvents.map((e) => e.rule)).size, 6);
for (const e of allEvents) for (const banned of ['Maria', 'Lopez', 'Dee', 'Adesa']) assert.ok(!e.jason.includes(banned), `${e.rule}: ${banned}`);

const mf = monthlyFacts(ledger, { monthly_bar: 6000, profit_floor: 1000 }, new Date('2026-11-01T14:00:00Z'));
assert.deepEqual([mf.month, mf.sold, mf.profit, mf.avgPerCar], ['2026-10', 2, 4500, 2250]);
assert.match(monthlyTemplate(mf), /Missed the \$6,000 bar by \$1,500/);
assert.match(monthlyTemplate(mf), /\$2,250 a car against the \$1,000 floor/);
assert.match(monthlyTemplate({ ...mf, monthlyBar: null, profitFloor: null }), /Set your monthly bar in Settings[\s\S]*Set your profit floor/);

// ---------- The guard on the model's rewording ----------
const tpl = 'Last week (2026-11-02 to 2026-11-08): 3 sold for $1,200 profit.';
assert.ok(keepsNumbers(tpl, 'You sold 3 cars last week for $1200.'), 'same numbers, commas or not');
assert.ok(keepsNumbers(tpl, 'From November 2 to November 8 you sold 3 cars for $1,200.'), 'a date written in words is not a new number');
assert.ok(!keepsNumbers(tpl, 'You sold 3 cars for $9,999.'), 'an invented figure fails');
assert.ok(!keepsNumbers(tpl, '3 sold for $1,200, about 12% up.'), 'an invented percentage fails');

// A brief built from the saved copy says so, dated in New York, and points at live numbers.
assert.equal(staleNote(null), '', 'live sheet: no note');
assert.match(staleNote('2026-11-14T03:30:00Z'), /^Numbers as of Nov 13: .*Check Home now for live numbers\.\n$/, 'late-evening read dates by New York, not UTC');

console.log('watch rules: all checks passed');
