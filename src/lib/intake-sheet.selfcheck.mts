/**
 * Self-check for the intake-sheet safety rules. No framework, no fixtures, no
 * network, no credential — checkLink() and columnLetter() are pure, which is
 * the whole reason they were split out of the I/O.
 *
 *   node --experimental-strip-types src/lib/intake-sheet.selfcheck.mts
 *
 * Run it after touching either rule. These two are what stand between a
 * mis-click and a damaged book of record.
 */

import assert from 'node:assert/strict';
import {
  buildFormulaCells,
  buildIntakeRow,
  buildUpdateCells,
  withRepair,
  checkLink,
  columnLetter,
  firstRowOf,
  formatSheetDate,
  locate,
  type IntakeVehicle,
} from './intake-sheet.ts';

assert.equal(columnLetter(0), 'A');
assert.equal(columnLetter(1), 'B');
assert.equal(columnLetter(25), 'Z');
assert.equal(columnLetter(26), 'AA');
assert.equal(columnLetter(27), 'AB');

// Column 0 is Ty's row-number, 1 is Stock #, 3 is Make — the live layout.
const STOCK = 1;
const MAKE = 3;
const grid = [
  ['', 'Stock #', 'Year', 'Make', 'Model'],
  ['1', 'TF-041', '2017', 'nissan', 'pathfinder'], // row 2, linked
  ['2', '', '2012', 'nissan', 'altima'], // row 3, free
  ['3', '', '', '', ''], // row 4, padding
];

const ok = checkLink(grid, STOCK, MAKE, 3, 'TF-090');
assert.equal(ok.ok, true, 'a free vehicle row must accept a new stock number');
assert.deepEqual(ok, { ok: true, row: 3, stockNumber: 'TF-090' });

// FILL-ONLY: never overwrite something Ty typed.
const filled = checkLink(grid, STOCK, MAKE, 2, 'TF-090');
assert.equal(filled.ok, false, 'an occupied cell must be refused');
assert.match((filled as { reason: string }).reason, /already reads TF-041/);

// UNIQUE: one stock number, one row. Case-insensitive, or a lowercase typo
// quietly creates a second link and the key stops being 1:1.
assert.equal(checkLink(grid, STOCK, MAKE, 3, 'TF-041').ok, false);
assert.equal(checkLink(grid, STOCK, MAKE, 3, 'tf-041').ok, false, 'case must not defeat the check');
assert.match(
  (checkLink(grid, STOCK, MAKE, 3, 'TF-041') as { reason: string }).reason,
  /already on sheet row 2/,
);

// A padding row is not a vehicle. The sheet is padded to 1000 rows, so without
// this a mis-typed row number writes into empty space and reports success.
assert.equal(checkLink(grid, STOCK, MAKE, 4, 'TF-090').ok, false);
assert.equal(checkLink(grid, STOCK, MAKE, 99, 'TF-090').ok, false, 'row past the end');

// Whitespace is trimmed, blank is refused.
assert.deepEqual(checkLink(grid, STOCK, MAKE, 3, '  TF-090  '), {
  ok: true,
  row: 3,
  stockNumber: 'TF-090',
});
assert.equal(checkLink(grid, STOCK, MAKE, 3, '   ').ok, false);

// ============================================================
// Building a new row. The header below is the live one, read from the sheet on
// 2026-09-10, trailing space on the last column included — locate() trims, and
// a fixture that tidied it up would stop testing that.
//
// THIS FIXTURE IS THE ONLY THING THAT KNOWS WHAT THE SHEET LOOKS LIKE. Nothing
// here reads the live sheet, so a column inserted there does not fail this file
// — it makes it quietly describe a sheet that no longer exists. When the sheet
// changes, this fixture changes by hand, in the same sitting. VIN was inserted
// at F on 2026-09-10 and every index from Miles rightward moved one place.
// ============================================================

const HEADER = [
  '', 'Stock #', 'Year', 'Make', 'Model', 'VIN', 'Miles', 'date of purchase',
  'Acquisition Source', 'Title On Hand?', 'Title Status', 'Purchase Price ($)',
  "What's Needed", 'Repair Cost (Est.) ($)', 'extra fees',
  'sellers fee/carwash/gas', 'Total Into Car ($)', 'Asking Price ($)',
  'Notes/Extras', 'Sold Price ($)', 'Sold Date', 'Sold To',
  'days in inventory', 'profit', 'Gas spent / car wash ', 'Owner',
];
const col = locate(HEADER);
assert.equal(col.stock, 1);
assert.equal(col.vin, 5);
assert.equal(col.purchase, 7);
assert.equal(col.purchasePrice, 11);
assert.equal(col.totalIntoCar, 16);
assert.equal(col.profit, 23);
assert.equal(col.soldTo, 21);
assert.equal(col.owner, 25); // appended 2026-09-14; nothing to its left moved

assert.equal(formatSheetDate('2026-09-07'), '9/7/2026');
assert.equal(formatSheetDate('2026-12-25'), '12/25/2026');
// The whole reason this does not go through Date: UTC midnight renders as the
// previous day in every timezone this dealership operates in.
assert.equal(formatSheetDate('2026-01-01T00:00:00Z'), '1/1/2026');

const car: IntakeVehicle = {
  stock_number: 'TF-084', year: '2013', make: 'Honda', model: 'Accord',
  // Deliberately lowercase: the uppercase and the placement are tested in one line.
  vin: '1hgcm82633a004352',
  mileage: 188346, purchase_date: '2026-09-07', acquisition_source: 'Nepa',
  title_on_hand: true, title_status: 'Clean', purchase_price: 3200,
  whats_needed: 'brakes', repair_cost_est: 450, extra_fees: 100,
  sellers_fee: 75, price: 5999, intake_notes: 'runs clean',
  owner: 'Ty', sold_price: null, sold_date: null, sold_to: null,
};
const built = buildIntakeRow(car, '196', col, HEADER.length);

assert.equal(built.length, 26, 'a row must be the full width of the sheet');
assert.equal(built[0], '196');
assert.equal(built[1], 'TF-084');
assert.equal(built[4], 'Accord');
assert.equal(built[5], '1HGCM82633A004352');
assert.equal(built[7], '9/7/2026');
assert.equal(built[8], 'Nepa');
assert.equal(built[9], 'Yes');
assert.equal(built[17], '5999');

// Ty writes mileage in thousands and reads this sheet himself.
assert.equal(built[6], '188k', '188346 must be written as 188k');
assert.equal(buildIntakeRow({ ...car, mileage: null }, '1', col, HEADER.length)[6], '');

// Money is a bare number. A '$' would store text and break every SUM on the
// column; the column's own currency format is what renders $3,200.
assert.equal(built[11], '3200');
assert.equal(built[13], '450');
for (const i of [11, 13, 14, 15, 17]) {
  assert.doesNotMatch(built[i], /[$,]/, `money cell ${i} must be a bare number`);
}

// The three computed columns are left empty here — formulas fill them.
for (const i of [col.totalIntoCar, col.daysInInventory, col.profit]) {
  assert.equal(built[i], '', 'the app must never assert a computed number');
}
// An unsold car writes nothing into the Sold columns...
for (const i of [col.soldPrice, col.soldDate, col.soldTo]) {
  assert.equal(built[i], '');
}
// ...and a sold one writes all three, so Ty's profit and days-in-inventory
// formulas compute on the row with nobody typing in the sheet.
const sold: IntakeVehicle = {
  ...car, sold_price: 5500, sold_date: '2026-10-01', sold_to: 'Jane Doe 5551234567',
};
const soldRow = buildIntakeRow(sold, '196', col, HEADER.length);
assert.equal(soldRow[19], '5500');
assert.equal(soldRow[20], '10/1/2026');
assert.equal(soldRow[21], 'Jane Doe 5551234567');

// Owner lands in the appended last column. The route has already turned the
// database value into the label Ty reads; null (unknown value) writes nothing.
assert.equal(built[25], 'Ty');
assert.equal(buildIntakeRow({ ...car, owner: 'Suave' }, '1', col, HEADER.length)[25], 'Suave');
assert.equal(buildIntakeRow({ ...car, owner: null }, '1', col, HEADER.length)[25], '');

// title_on_hand is a boolean, and unknown is not the same as No.
assert.equal(buildIntakeRow({ ...car, title_on_hand: false }, '1', col, HEADER.length)[9], 'No');
assert.equal(buildIntakeRow({ ...car, title_on_hand: null }, '1', col, HEADER.length)[9], '');

// ============================================================
// Formulas.
// ============================================================

const formulas = buildFormulaCells(col, 197);
assert.deepEqual(formulas, [
  { column: 16, formula: '=IF(L197="","",SUM(L197,N197,O197,P197))' },
  { column: 22, formula: '=IF(OR(U197="",H197=""),"",U197-H197)' },
  { column: 23, formula: '=IF(OR(T197="",Q197=""),"",T197-Q197)' },
]);

// SUM rather than K197+M197+...: 'extra fees' and 'sellers fee' carry text
// entries today ('50 uber', '100 ra'). '+' turns one of those into #VALUE! for
// the whole column; SUM ignores them. A future edit could quietly undo this.
assert.match(formulas[0].formula, /SUM\(/, 'Total Into Car must use SUM, not +');

// Blank until the inputs exist: no purchase price must not read as $0 cost,
// or the whole sale shows up as profit.
assert.match(formulas[0].formula, /^=IF\(L197="",""/, 'no purchase price, no total');
assert.match(formulas[2].formula, /OR\(T197="",Q197=""\)/, 'no cost, no profit');
assert.doesNotMatch(formulas[0].formula, /\+/);

// Row numbers must track the row, or every appended formula reads one car's
// costs against another car's sale.
assert.equal(buildFormulaCells(col, 198)[0].formula, '=IF(L198="","",SUM(L198,N198,O198,P198))');

// ============================================================
// Updating a row that is already on the sheet. Purchase details arrive over
// the days after the car does, so a re-save must reach the existing row —
// cell by cell, never blanking what Ty typed, never touching a formula.
// ============================================================

const existing = new Array<string>(HEADER.length).fill('');
existing[col.label] = '143';
existing[col.stock] = 'TF-084';
existing[col.make] = 'Honda';
existing[col.purchase] = '9/7/2026';
existing[col.purchasePrice] = ''; // blank on the sheet, app knows it
existing[col.repairCost] = '1500'; // Ty typed it, app does not know it
existing[col.totalIntoCar] = '=SUM(L143,N143,O143,P143)';

const later: IntakeVehicle = {
  ...car, purchase_price: 2500, repair_cost_est: null, purchase_date: '2026-09-07',
  whats_needed: 'brakes',
};
const changed = buildUpdateCells(later, existing, col, HEADER.length);
const changedCols = new Set(changed.map((c) => c.column));

assert.ok(changedCols.has(col.purchasePrice), 'an empty sheet cell the app knows must be filled');
assert.equal(changed.find((c) => c.column === col.purchasePrice)?.value, '2500');
assert.ok(changedCols.has(col.whatsNeeded));
// NEVER BLANK: the app's null must not erase what Ty typed.
assert.ok(!changedCols.has(col.repairCost), 'a null in the app must leave the sheet cell alone');
// Equal values are not rewritten.
assert.ok(!changedCols.has(col.purchase), 'an unchanged value must not be written');
// Keys and computed/sold columns are never in the update set.
for (const i of [
  col.label, col.stock, col.totalIntoCar, col.profit, col.daysInInventory,
  col.soldPrice, col.soldDate,
]) {
  assert.ok(!changedCols.has(i), `column ${i} must never be updated by the app`);
}
for (const c of changed) {
  assert.notEqual(c.value, '', 'an update must never write an empty string');
}

// APP WINS (decided 2026-09-14): two different non-empty values → the app's.
// Flip this one assertion if the rule ever changes to fill-only.
const disagree = [...existing];
disagree[col.purchasePrice] = '2000';
const overwrite = buildUpdateCells(later, disagree, col, HEADER.length);
assert.equal(
  overwrite.find((c) => c.column === col.purchasePrice)?.value, '2500',
  'when the app and the sheet disagree, the app overwrites',
);

// The sale reaches an existing row, and the computed columns still never do.
const soldChanged = new Set(buildUpdateCells(sold, existing, col, HEADER.length).map((c) => c.column));
assert.ok(soldChanged.has(col.soldPrice) && soldChanged.has(col.soldDate) && soldChanged.has(col.soldTo));
for (const i of [col.totalIntoCar, col.profit, col.daysInInventory]) {
  assert.ok(!soldChanged.has(i), 'recording a sale must not write a computed cell');
}

// Nothing to do when everything matches — the caller reports "already matched".
const matched = buildIntakeRow(later, '143', col, HEADER.length);
assert.deepEqual(buildUpdateCells(later, matched, col, HEADER.length), []);

// The repair marker: on, kept, stripped, and the one blank an update may write.
assert.equal(withRepair('', true), 'IN REPAIR');
assert.equal(withRepair('trans', true), 'IN REPAIR, trans');
assert.equal(withRepair('In repair, trans', true), 'In repair, trans', 'already marked: left as Ty typed it');
assert.equal(withRepair('In repair, trans', false), 'trans');
assert.equal(withRepair('IN REPAIR', false), '');
assert.equal(withRepair('brakes', false), 'brakes', 'no marker, nothing to strip');
const repairRow = [...existing];
repairRow[col.whatsNeeded] = 'In repair, trans';
const out = buildUpdateCells({ ...car, purchase_date: '2026-09-07', whats_needed: null, in_repair: false }, repairRow, col, HEADER.length);
assert.equal(out.find((c) => c.column === col.whatsNeeded)?.value, 'trans', 'leaving repair keeps the note');
const goIn = buildUpdateCells({ ...car, purchase_date: '2026-09-07', whats_needed: null, in_repair: true }, existing, col, HEADER.length);
assert.equal(goIn.find((c) => c.column === col.whatsNeeded)?.value, 'IN REPAIR');
const onlyMarker = [...existing];
onlyMarker[col.whatsNeeded] = 'IN REPAIR';
assert.equal(
  buildUpdateCells({ ...car, purchase_date: '2026-09-07', whats_needed: null, in_repair: false }, onlyMarker, col, HEADER.length)
    .find((c) => c.column === col.whatsNeeded)?.value, '',
  'the one cell an update may blank',
);
assert.ok(!buildUpdateCells({ ...car, purchase_date: '2026-09-07', whats_needed: null, in_repair: true }, repairRow, col, HEADER.length)
  .some((c) => c.column === col.whatsNeeded), 'already in repair on the sheet: nothing written');

// ============================================================
// Where the append landed.
// ============================================================

assert.equal(firstRowOf("'Copy of car intake'!A197:X199"), 197);
assert.equal(firstRowOf("'Copy of car intake'!A197"), 197);
// Anchored to the '!' — a sheet name with digits in it must not read as the row.
assert.equal(firstRowOf("'Copy of car intake 2'!A197:X199"), 197);
assert.equal(firstRowOf(undefined), null, 'a missing range must be caught, not guessed');
assert.equal(firstRowOf(''), null);

console.log(
  'Self-check PASSED — fill-only, unique (case-insensitive), vehicle-rows-only, ' +
    'A1 math, row building (placement, VIN uppercased, bare money, 188k, empty ' +
    'computed cells), ' +
    'M/D/YYYY dates, SUM formulas, appended-range parsing, update cells ' +
    '(fill, never blank, app overwrites, keys and formulas untouched), owner label, sale cells.',
);
