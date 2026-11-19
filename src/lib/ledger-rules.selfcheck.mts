// src/lib/ledger-rules.selfcheck.mts — `npm run check:ledger`
// The first half ports JOVIS's collector self-check (collect_car_intake.py
// demo()) value for value, so both readers are held to the same fixture.
import assert from 'node:assert/strict';
import {
  num, asDate, resolveYear, parseLedger, soldIn, summarizeSales, summarizeStock,
  profitDiffers, daysOnLot, LedgerHeaderError, periodRange, daysIn, cumulativeProfit,
} from './ledger-rules.ts';

assert.equal(num('$1,400'), 1400);
assert.equal(num('1400.00'), 1400);
assert.equal(num('N/A'), null);
assert.equal(num('unknown'), null);
assert.equal(num('Trade in'), null);
assert.equal(num('0x10'), null, 'hex is not money');
assert.equal(asDate('9/5/2025'), '2025-09-05');
assert.equal(asDate('2/26'), null);
assert.equal(asDate('2/??/'), null);
assert.equal(asDate('2025'), null);
assert.equal(asDate('3/30'), null);
assert.equal(asDate('2/30/2026'), null, 'no Feb 30');
assert.equal(asDate('9/7/26'), '2026-09-07');
assert.equal(resolveYear(3, 30, '2026-01-01', '2026-12-01'), '2026-03-30');
assert.equal(resolveYear(1, 5, '2025-12-20', '2026-02-01'), '2026-01-05');
assert.equal(resolveYear(6, 1, '2026-07-01', '2026-08-01'), null);
assert.equal(resolveYear(2, 30, '2026-01-01', '2026-12-01'), null);

const H = ['', 'Stock #', 'Year', 'Make', 'Model', 'VIN', 'date of purchase', 'Acquisition Source',
  'Purchase Price ($)', "What's Needed", 'Total Into Car ($)', 'Asking Price ($)', 'Sold Price ($)',
  'Sold Date', 'Sold To', 'profit', 'Owner'];
const row = (kw: Record<string, string>) => H.map((h) => kw[h] ?? '');
const grid = [
  H,
  row({ '': '1', Year: '2015', Make: 'bmw', Model: '330i', 'date of purchase': '1/1/2026',
    'Purchase Price ($)': '$1,000', 'Total Into Car ($)': '$2,000', 'Sold Price ($)': '$3,000',
    'Sold Date': '2/1/2026', 'Sold To': 'Jane Doe 5551234567', profit: '1000' }),
  row({ '': '2', Year: '2012', Make: 'gmc', Model: 'acadia', 'date of purchase': '1/5/2026',
    'Purchase Price ($)': '$800', 'Total Into Car ($)': '$800' }),
  row({ '': '3', Year: '2003', Make: 'chevy', Model: 'tahoe', 'date of purchase': '1/9/2026',
    'Purchase Price ($)': '50th n 2nd ave', 'Total Into Car ($)': '$1,000', 'Sold Price ($)': 'Trade in',
    'Sold Date': '2/26', profit: 'Trade in' }),
  row({ '': '5', Year: '2016', Make: 'kia', Model: 'rio', 'date of purchase': '1/12/2026',
    'Total Into Car ($)': '$900', 'Sold Price ($)': '$1,500', 'Sold Date': '3/1' }),
  row({ '': '6', Year: '2017', Make: 'audi', Model: 'a4', 'date of purchase': '1/20/2026',
    'Total Into Car ($)': '$900', 'Sold Price ($)': '$1,500', 'Sold Date': '4/1/2026' }),
  row({ '': '4' }),
  H.map(() => ''),
];
const { cars, drops } = parseLedger(grid);
assert.equal(cars.length, 5);
const kia = cars.find((c) => c.make === 'kia')!;
assert.equal(kia.soldDate, '2026-03-01', 'bare M/D resolved from neighbours');
assert.equal(kia.daysHeld, 48);
assert.equal(cars[0].row, 2);
assert.equal(cars[0].daysHeld, 31);
assert.equal(cars[1].daysHeld, null);
assert.equal(cars[2].daysHeld, null);
assert.equal(cars[2].soldPrice, null, "'Trade in' is not money");
assert.equal(cars[2].state, 'in_stock', 'an unknown sold date is not a sale (collector keys sold on the date)');
assert.equal(drops.soldPrice, 1);
assert.equal(drops.soldDate, 1, 'only the explicitly unknown 2/26');
assert.equal(drops.profit, 1);

// A column inserted at A must not shift anything.
const shifted = parseLedger(grid.map((r) => ['Not A Real Column', ...r])).cars;
assert.deepEqual(shifted.map((c) => c.totalIntoCar), cars.map((c) => c.totalIntoCar));
// Missing or duplicate headers fail loudly.
assert.throws(() => parseLedger([H.filter((h) => h !== 'profit'), ...grid.slice(1)]), LedgerHeaderError);
assert.throws(() => parseLedger([[...H, 'Owner'], ...grid.slice(1)]), LedgerHeaderError);

// States, owners and summaries (generate_metrics.py's per-owner block).
const g2 = [
  H,
  row({ Make: 'honda', 'date of purchase': '10/1/2026', 'Total Into Car ($)': '$2,000', 'Sold Price ($)': '$3,500', 'Sold Date': '10/20/2026', profit: '1500' }),
  row({ Make: 'toyota', 'date of purchase': '10/5/2026', 'Total Into Car ($)': '$2,500', 'Sold Price ($)': '$3,000', 'Sold Date': '11/2/2026', profit: '600', Owner: 'Ty' }),
  row({ Make: 'nissan', 'date of purchase': '10/9/2026', 'Total Into Car ($)': '$1,000', 'Sold Date': '11/3/2026' }),
  row({ Make: 'ford', 'date of purchase': '10/12/2026', 'Total Into Car ($)': '$1,800', 'Asking Price ($)': '$3,495', Owner: 'Suave' }),
  row({ Make: 'lexus', 'date of purchase': '10/20/2026', 'Total Into Car ($)': '$3,000', "What's Needed": ' IN REPAIR transmission' }),
  row({ Make: 'mazda', 'date of purchase': '9/1/2026', 'Asking Price ($)': '$2,795' }),
  row({ Make: 'chevy', 'date of purchase': '9/2/2026', 'Total Into Car ($)': '$1,500', 'Sold To': 'KEPT: work truck' }),
  row({ Make: 'saab', 'date of purchase': '9/3/2026', 'Total Into Car ($)': '$700', 'Sold To': 'junked' }),
  row({ Make: 'buick', 'date of purchase': '9/4/2026', 'Total Into Car ($)': '$900', 'Sold Price ($)': '$2,000', 'Sold Date': '9/30/2026', 'Sold To': 'KEPT then sold', profit: '1000' }),
];
const c2 = parseLedger(g2).cars;
assert.deepEqual(c2.map((c) => c.state), ['sold', 'sold', 'sold', 'in_stock', 'in_repair', 'in_stock', 'kept', 'junked', 'sold']);
assert.equal(c2[0].owner, 'Ty', 'blank owner is Ty');

const ty = summarizeSales(soldIn(c2, 'Ty'));
assert.equal(ty.sold, 4);
assert.equal(ty.profit, 3100);
assert.equal(ty.missingProfit, 1, 'the nissan has no profit figure');
const nov = summarizeSales(soldIn(c2, 'Ty', '2026-11-01', '2026-11-30'));
assert.deepEqual([nov.sold, nov.profit, nov.missingProfit], [2, 600, 1]);

const stockTy = summarizeStock(c2, 'Ty');
assert.equal(stockTy.count, 2, 'lexus (in repair) and mazda');
assert.equal(stockTy.money, 3000, 'mazda has no cost, so it adds nothing');
assert.equal(stockTy.missingCost, 1);
assert.deepEqual(stockTy.inRepair, { count: 1, money: 3000 });
assert.deepEqual(stockTy.kept, { count: 1, money: 1500 });
assert.deepEqual(stockTy.junked, { count: 1, money: 700 });
assert.equal(summarizeStock(c2, 'Suave').money, 1800);
assert.equal(summarizeStock(c2, 'all').count, 3);
assert.equal(summarizeStock(c2, 'Ty').noAskingPrice, 1, 'lexus has no asking price');

assert.deepEqual(profitDiffers(c2, 'Ty'), { rows: 3, differs: 2 }, 'toyota (3000 − 2500 ≠ 600) and buick (2000 − 900 ≠ 1000)');
assert.equal(daysOnLot(c2[3], '2026-11-12'), 31);
assert.equal(daysOnLot(c2[0], '2026-11-12'), null, 'sold cars are off the lot');
// Repair pauses the clock. c2[3] was bought 31 days before 2026-11-12.
assert.equal(daysOnLot({ ...c2[3], repairDays: 5 }, '2026-11-12'), 26, 'finished repairs come off');
assert.equal(daysOnLot({ ...c2[3], state: 'in_repair', repairSince: '2026-11-02', repairDays: 5 }, '2026-11-12'), 16, 'and so does the current one');
assert.equal(daysOnLot({ ...c2[3], state: 'in_repair', repairSince: '2026-11-02' }, '2026-11-20'), 21, 'frozen while in repair');
assert.equal(daysOnLot({ ...c2[3], state: 'in_repair' }, '2026-11-12'), null, 'in repair on the sheet, no start in the admin: no count');
assert.equal(daysOnLot({ ...c2[3], repairDays: 99 }, '2026-11-12'), 0, 'never below zero');

// Periods. This month vs last month to the same day, cut at a short month's end.
assert.deepEqual(periodRange('this_month', '2026-11-12'), {
  from: '2026-11-01', to: '2026-11-12', prevFrom: '2026-10-01', prevTo: '2026-10-12', label: 'Nov', prevLabel: 'Oct' });
assert.equal(periodRange('this_month', '2026-03-31').prevTo, '2026-02-28', 'Feb has no 31st');
assert.equal(periodRange('this_month', '2026-01-15').prevFrom, '2025-12-01', 'crosses the year');
assert.deepEqual(periodRange('last_month', '2026-11-12'), {
  from: '2026-10-01', to: '2026-10-31', prevFrom: '2026-09-01', prevTo: '2026-09-30', label: 'Oct', prevLabel: 'Sep' });
assert.deepEqual(periodRange('last_month', '2026-01-05'), {
  from: '2025-12-01', to: '2025-12-31', prevFrom: '2025-11-01', prevTo: '2025-11-30', label: 'Dec', prevLabel: 'Nov' });
const l30 = periodRange('last_30', '2026-11-12');
assert.deepEqual([l30.from, l30.to, l30.prevFrom, l30.prevTo], ['2026-10-14', '2026-11-12', '2026-09-14', '2026-10-13']);
assert.equal(daysIn(l30.from, l30.to), 30);
assert.equal(daysIn(l30.prevFrom, l30.prevTo), 30);
// Running profit: honda +1500 on Oct 20 only; the nissan (no figure) adds nothing.
const oct = cumulativeProfit(c2, 'Ty', '2026-10-01', '2026-10-31');
assert.equal(oct.length, 31);
assert.deepEqual([oct[18], oct[19], oct[30]], [0, 1500, 1500]);
assert.deepEqual(cumulativeProfit(c2, 'Ty', '2026-11-01', '2026-11-03'), [0, 600, 600]);

console.log('ledger-rules: all checks passed');
