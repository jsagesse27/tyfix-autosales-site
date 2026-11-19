/**
 * Ty's car-intake Google Sheet — the dealership's book of record.
 *
 * Ty logs a car here when he BUYS it. The site listing is created a few days
 * later (median 3 days, 74% within a week, measured across 83 vehicles on
 * 2026-09-06). So by the time a vehicle is saved in the admin, its sheet row
 * almost always already exists. That is why linking is "pick the row", not
 * "create the row": the row is already there and needs a stock number, and
 * guessing which one is what the historical backfill had to do.
 *
 * Everything here is read-only except linkStockNumber(), which writes a single
 * cell under two rules enforced in code:
 *
 *   FILL-ONLY     a stock number is written only into an empty cell, so
 *                 nothing Ty typed can ever be destroyed.
 *   UNIQUE        a stock number already used on another row is refused. The
 *                 whole point of the key is that it is 1:1; a silent duplicate
 *                 would break every automation built on top of it.
 *
 * Credential: GOOGLE_SERVICE_ACCOUNT_JSON, the full service account JSON. The
 * account must have Editor on the sheet. It is a server-only secret and must
 * never reach the browser, which is why the admin page calls a route rather
 * than the Sheets API directly.
 */

import { JWT } from 'google-auth-library';

const SHEET_ID = '1Fkv-leo88D4WbBTcjn14pV3kuHkYpjs3FQL2MVqsjdE';
const SHEET_NAME = 'Copy of car intake';
const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];
export const API = 'https://sheets.googleapis.com/v4/spreadsheets';

export const STOCK_HEADER = 'Stock #';

export type IntakeRow = {
  /** 1-based spreadsheet row, which is what a write targets. */
  row: number;
  /** Ty's own row number column. Shown to a human; never used to address a cell. */
  label: string;
  year: string;
  make: string;
  model: string;
  vin: string;
  miles: string;
  purchaseDate: string;
  stockNumber: string;
};

/** The service-account client; also used by the Jason feed (jason-feed.ts). */
export function client(): JWT {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    throw new Error(
      'GOOGLE_SERVICE_ACCOUNT_JSON is not set. Add the service account JSON ' +
        'to the Vercel project environment before linking sheet rows.',
    );
  }
  // A pasted key often arrives with literal \n instead of newlines. Left
  // unfixed this fails inside the crypto layer with an opaque PEM error that
  // reads like a permissions problem, so it is worth the one line here.
  const keys = JSON.parse(raw);
  return new JWT({
    email: keys.client_email,
    key: (keys.private_key ?? '').replace(/\\n/g, '\n'),
    scopes: SCOPES,
  });
}

/** A1 column letter from a 0-based index. 0 -> A, 26 -> AA. */
export function columnLetter(index: number): string {
  let letters = '';
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

/** The whole tab as formatted text, header row first. Home's ledger reads it too. */
export async function readGrid(): Promise<string[][]> {
  const auth = client();
  const url = `${API}/${SHEET_ID}/values/${encodeURIComponent(SHEET_NAME)}`;
  const res = await auth.fetch<{ values?: string[][] }>(url);
  return res.data.values ?? [];
}

/**
 * Column positions by HEADER NAME, never by position. A column inserted at the
 * left of this sheet has happened once already (Stock # itself, 2026-09-06),
 * and a position-based reader would have silently written into the wrong
 * field from that day on.
 */
export function locate(header: string[]) {
  const at = (name: string) => header.findIndex((h) => h.trim() === name);
  const stock = at(STOCK_HEADER);
  if (stock < 0) {
    throw new Error(`No ${STOCK_HEADER} column in the sheet.`);
  }
  return {
    stock,
    label: at(''), // Ty's row-number column, which has a blank header
    year: at('Year'),
    make: at('Make'),
    model: at('Model'),
    vin: at('VIN'), // added to the sheet 2026-09-10 at column F
    miles: at('Miles'),
    purchase: at('date of purchase'),
    source: at('Acquisition Source'),
    titleOnHand: at('Title On Hand?'),
    titleStatus: at('Title Status'),
    purchasePrice: at('Purchase Price ($)'),
    whatsNeeded: at("What's Needed"),
    repairCost: at('Repair Cost (Est.) ($)'),
    extraFees: at('extra fees'),
    sellersFee: at('sellers fee/carwash/gas'),
    totalIntoCar: at('Total Into Car ($)'),
    askingPrice: at('Asking Price ($)'),
    notes: at('Notes/Extras'),
    soldPrice: at('Sold Price ($)'),
    soldDate: at('Sold Date'),
    soldTo: at('Sold To'),
    daysInInventory: at('days in inventory'),
    profit: at('profit'),
    owner: at('Owner'), // added to the sheet 2026-09-14 at column Z; blank means Ty
  };
}

export type IntakeColumns = ReturnType<typeof locate>;

const cell = (row: string[], i: number) => (i >= 0 && i < row.length ? row[i].trim() : '');

/**
 * Rows that have a vehicle on them and no stock number yet, newest purchase
 * first. Newest-first rather than ranked-by-similarity on purpose: the person
 * picking has the car's paperwork in front of them, and a ranked list invites
 * accepting the top row without reading it, which is the exact failure the
 * pick-do-not-guess design exists to avoid.
 */
export async function unlinkedRows(limit = 25): Promise<IntakeRow[]> {
  const grid = await readGrid();
  if (grid.length < 2) return [];
  const col = locate(grid[0]);

  const rows: IntakeRow[] = [];
  for (let i = 1; i < grid.length; i++) {
    const raw = grid[i];
    if (cell(raw, col.stock)) continue; // already linked
    if (!cell(raw, col.make)) continue; // padding row, not a vehicle
    rows.push({
      row: i + 1,
      label: cell(raw, col.label),
      year: cell(raw, col.year),
      make: cell(raw, col.make),
      model: cell(raw, col.model),
      vin: cell(raw, col.vin),
      miles: cell(raw, col.miles),
      purchaseDate: cell(raw, col.purchase),
      stockNumber: '',
    });
  }
  // Undated rows sort last rather than being dropped: a row with no purchase
  // date is still a real car someone may need to link.
  rows.sort((a, b) => (b.purchaseDate || '').localeCompare(a.purchaseDate || ''));
  return rows.slice(0, limit);
}

/**
 * The row this stock number is already on, or null. Lets the admin show
 * "linked to row 143" instead of offering to link something twice.
 */
export async function linkedRowFor(stockNumber: string): Promise<IntakeRow | null> {
  const stock = stockNumber.trim().toUpperCase();
  if (!stock) return null;
  const grid = await readGrid();
  if (grid.length < 2) return null;
  const col = locate(grid[0]);

  for (let i = 1; i < grid.length; i++) {
    const raw = grid[i];
    if (cell(raw, col.stock).toUpperCase() !== stock) continue;
    return {
      row: i + 1,
      label: cell(raw, col.label),
      year: cell(raw, col.year),
      make: cell(raw, col.make),
      model: cell(raw, col.model),
      vin: cell(raw, col.vin),
      miles: cell(raw, col.miles),
      purchaseDate: cell(raw, col.purchase),
      stockNumber: cell(raw, col.stock),
    };
  }
  return null;
}

export type LinkResult =
  | { ok: true; row: number; stockNumber: string }
  | { ok: false; reason: string };

/**
 * Write one stock number into one empty cell.
 *
 * The grid is re-read inside this call rather than trusted from the caller.
 * The list the admin picked from was fetched seconds-to-minutes earlier, and
 * Ty edits this sheet by hand all day. Checking against a stale snapshot would
 * make FILL-ONLY a claim about the past instead of a rule about the write.
 */
/**
 * The two safety rules, as a pure decision over a grid so they can be tested
 * without a network or a credential. linkStockNumber() does the I/O and calls
 * this; nothing else decides whether a write is allowed.
 */
export function checkLink(
  grid: string[][],
  stockCol: number,
  makeCol: number,
  row: number,
  stockNumber: string,
): LinkResult {
  const stock = stockNumber.trim();
  if (!stock) return { ok: false, reason: 'No stock number given.' };

  // UNIQUE. Case-insensitive: 'tf-012' and 'TF-012' are the same key, and a
  // case-sensitive check would let a lowercase typo create a second link.
  const duplicate = grid.findIndex(
    (raw, i) => i > 0 && cell(raw, stockCol).toUpperCase() === stock.toUpperCase(),
  );
  if (duplicate >= 0) {
    return {
      ok: false,
      reason: `${stock} is already on sheet row ${duplicate + 1}. A stock number links to exactly one row.`,
    };
  }

  const target = grid[row - 1];
  if (!target || !cell(target, makeCol)) {
    return { ok: false, reason: `Sheet row ${row} is not a vehicle row.` };
  }
  // FILL-ONLY.
  const occupied = cell(target, stockCol);
  if (occupied) {
    return { ok: false, reason: `Sheet row ${row} already reads ${occupied}.` };
  }
  return { ok: true, row, stockNumber: stock };
}

export async function linkStockNumber(row: number, stockNumber: string): Promise<LinkResult> {
  const grid = await readGrid();
  const col = locate(grid[0]);

  const verdict = checkLink(grid, col.stock, col.make, row, stockNumber);
  if (!verdict.ok) return verdict;
  const stock = verdict.stockNumber;

  const range = `${SHEET_NAME}!${columnLetter(col.stock)}${row}`;
  const auth = client();
  await auth.fetch({
    url: `${API}/${SHEET_ID}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
    method: 'PUT',
    data: { values: [[stock]] },
  });
  return { ok: true, row, stockNumber: stock };
}

// ============================================================
// Writing and updating a row — the acquisition path.
//
// Everything above assumes the row already exists, because until now a car
// entered the business by Ty typing it into this sheet. The admin is now the
// place a purchase is recorded, so it creates the row — and, because the
// invoice, the title and the repair quote arrive over the days after the car
// does, it updates the row when those numbers are filled in later.
//
// The builders below are pure so the self-check can reach them with no
// network and no credential. syncIntakeRows() does the I/O.
// ============================================================

/** What the sheet needs to know about a car. A subset of the vehicles row. */
export type IntakeVehicle = {
  stock_number: string | null;
  year: string | null;
  make: string | null;
  model: string | null;
  vin: string | null;
  mileage: number | null;
  purchase_date: string | null;
  acquisition_source: string | null;
  title_on_hand: boolean | null;
  title_status: string | null;
  purchase_price: number | null;
  whats_needed: string | null;
  repair_cost_est: number | null;
  extra_fees: number | null;
  sellers_fee: number | null;
  price: number | null;
  intake_notes: string | null;
  /**
   * The LABEL as the sheet shows it ('Ty', 'Suave'), not the database value.
   * The route maps it (VEHICLE_OWNERS) before calling in; this module stays
   * free of app imports so the self-check can run under bare node.
   */
  owner: string | null;
  sold_price: number | null;
  sold_date: string | null;
  sold_to: string | null;
  /** listing_status === 'in_repair'. Left out = What's Needed is handled as before. */
  in_repair?: boolean;
};

/**
 * What's Needed with the repair marker on or off (2026-11-18). The sheet says
 * a car is in repair when the cell starts with "in repair" (ledger-rules.ts,
 * JOVIS generate_metrics.py), so the admin's status writes that prefix and
 * leaving repair strips it, keeping any note after it ("In repair, trans").
 */
export function withRepair(text: string, inRepair: boolean): string {
  const t = text.trim();
  const marked = t.toLowerCase().startsWith('in repair');
  if (inRepair) return marked ? t : t ? `IN REPAIR, ${t}` : 'IN REPAIR';
  return marked ? t.replace(/^in repair[\s,:;.-]*/i, '') : t;
}

/**
 * ISO date to the M/D/YYYY the sheet already uses ('8/25/2026'). Split on the
 * hyphens rather than going through Date: `new Date('2026-09-07')` parses as
 * UTC midnight and renders as the 6th in any timezone west of Greenwich,
 * which is every timezone this dealership operates in.
 */
export function formatSheetDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!y || !m || !d) return '';
  return `${Number(m)}/${Number(d)}/${y}`;
}

/** Ty writes mileage as '188k'. He reads this sheet; the collector parses both. */
function milesK(mileage: number | null): string {
  if (mileage === null || !Number.isFinite(mileage) || mileage <= 0) return '';
  return `${Math.floor(mileage / 1000)}k`;
}

const money = (n: number | null) =>
  n === null || !Number.isFinite(n) ? '' : String(n);

/**
 * One car as 24 sheet cells, placed by located column so an inserted column
 * moves the value with it.
 *
 * Money is written as a bare number. The column's own currency format renders
 * it as $12,800 — writing the '$' would store text and break every SUM built
 * on the column.
 *
 * Total Into Car, days in inventory and profit are left EMPTY here and filled
 * with formulas by buildFormulaCells(). The app must never assert a computed
 * number Ty could disagree with. The sold columns are written when the app
 * knows the sale and left empty otherwise — the same fill-never-blank rule as
 * every other cell — and Ty's profit and days-in-inventory formulas compute
 * from them the moment they land.
 */
export function buildIntakeRow(
  v: IntakeVehicle,
  label: string,
  col: IntakeColumns,
  width: number,
): string[] {
  const row = new Array<string>(width).fill('');
  const put = (i: number, value: string) => {
    if (i >= 0 && i < width) row[i] = value;
  };

  put(col.label, label);
  put(col.stock, (v.stock_number ?? '').trim());
  put(col.year, v.year ?? '');
  put(col.make, v.make ?? '');
  put(col.model, v.model ?? '');
  put(col.vin, (v.vin ?? '').trim().toUpperCase());
  put(col.miles, milesK(v.mileage));
  put(col.purchase, v.purchase_date ? formatSheetDate(v.purchase_date) : '');
  put(col.source, v.acquisition_source ?? '');
  put(col.titleOnHand, v.title_on_hand === null ? '' : v.title_on_hand ? 'Yes' : 'No');
  put(col.titleStatus, v.title_status ?? '');
  put(col.purchasePrice, money(v.purchase_price));
  put(col.whatsNeeded, v.in_repair === undefined ? v.whats_needed ?? '' : withRepair(v.whats_needed ?? '', v.in_repair));
  put(col.repairCost, money(v.repair_cost_est));
  put(col.extraFees, money(v.extra_fees));
  put(col.sellersFee, money(v.sellers_fee));
  put(col.askingPrice, money(v.price));
  put(col.notes, v.intake_notes ?? '');
  put(col.soldPrice, money(v.sold_price));
  put(col.soldDate, v.sold_date ? formatSheetDate(v.sold_date) : '');
  put(col.soldTo, v.sold_to ?? '');
  put(col.owner, v.owner ?? '');

  return row;
}

export type FormulaCell = { column: number; formula: string };

/**
 * The three computed cells for one appended row.
 *
 * SUM rather than K+M+N+O: 'extra fees' and 'sellers fee' carry text entries
 * today ('50 uber', '100 ra'), and '+' turns one of those into #VALUE! for
 * the whole column while SUM ignores them.
 *
 * Each formula stays BLANK until its inputs exist. A car with no purchase
 * price would otherwise total $0 and report its whole sale as profit, which
 * is exactly how a car added without a purchase record (a VIN import, a trade
 * recorded after the fact) would corrupt the profit numbers. Blank reads as
 * "unknown" to Ty and to JOVIS's collector, which skips it.
 *
 * Column letters come from the located header, never hardcoded. A hardcoded
 * 'P' survives exactly until someone inserts a column, which has already
 * happened once on this sheet.
 */
export function buildFormulaCells(col: IntakeColumns, row: number): FormulaCell[] {
  const L = (i: number) => columnLetter(i) + row;
  return [
    {
      column: col.totalIntoCar,
      formula: `=IF(${L(col.purchasePrice)}="","",SUM(${L(col.purchasePrice)},${L(col.repairCost)},${L(col.extraFees)},${L(col.sellersFee)}))`,
    },
    {
      column: col.daysInInventory,
      formula: `=IF(OR(${L(col.soldDate)}="",${L(col.purchase)}=""),"",${L(col.soldDate)}-${L(col.purchase)})`,
    },
    {
      column: col.profit,
      formula: `=IF(OR(${L(col.soldPrice)}="",${L(col.totalIntoCar)}=""),"",${L(col.soldPrice)}-${L(col.totalIntoCar)})`,
    },
  ];
}

export type UpdateCell = { column: number; value: string };

/**
 * The cells that change when a car already on the sheet is saved again.
 *
 * Per cell, never per row. The rule is the same one sheet_writeback.py
 * follows: a value the app knows is written, a value the app does not know
 * leaves the cell alone. An admin save can therefore fill a blank or correct
 * a number, but it can never erase something Ty typed.
 *
 * When both sides hold a value and they differ, THE APP WINS (decided
 * 2026-09-14). The admin is where purchases are recorded and corrected; a
 * value that cannot be corrected from the app sends Ty back to the sheet.
 * Known ceiling: a price Ty fixes on the sheet reverts on the next app save
 * of that car.
 *
 * The two keys are never touched. The formula and sold columns fall out on
 * their own: buildIntakeRow() leaves them '' and '' is never written. The
 * self-check asserts that explicitly rather than trusting the derivation.
 */
export function buildUpdateCells(
  v: IntakeVehicle,
  existing: string[],
  col: IntakeColumns,
  width: number,
): UpdateCell[] {
  const wanted = buildIntakeRow(v, '', col, width);
  const cells: UpdateCell[] = [];
  for (let i = 0; i < wanted.length; i++) {
    if (i === col.label || i === col.stock) continue;
    const value = wanted[i];
    if (value === '') continue;
    // ponytail: string equality after the app's own formatting. A sheet cell
    // showing '1,500' against an app '1500' is rewritten with the same number,
    // which is harmless under USER_ENTERED. Add a numeric compare if that
    // ever shows up as noise in the status line.
    if (cell(existing, i) === value) continue;
    cells.push({ column: i, value });
  }
  // The repair marker. The one cell an update may blank: a What's Needed that
  // only said "IN REPAIR" when the car leaves repair.
  if (v.in_repair !== undefined && col.whatsNeeded >= 0 && col.whatsNeeded < width) {
    const now = cell(existing, col.whatsNeeded);
    const next = withRepair((v.whats_needed ?? '').trim() || now, v.in_repair);
    const rest = cells.filter((c) => c.column !== col.whatsNeeded);
    return next === now ? rest : [...rest, { column: col.whatsNeeded, value: next }];
  }
  return cells;
}

export type SyncResult = {
  appended: { stockNumber: string; row: number }[];
  updated: { stockNumber: string; row: number; cells: number }[];
  skipped: { stockNumber: string; reason: string }[];
};

/** A1 range for the body of a batchUpdate. The sheet name has spaces in it. */
function a1(column: number, row: number): string {
  return `'${SHEET_NAME}'!${columnLetter(column)}${row}`;
}

/**
 * Append one row per vehicle not yet on the sheet, write the formulas into
 * them, then update the rows of vehicles already there, cell by cell.
 *
 * TWO CALLS, NOT ONE. A formula needs its own row number and the row number is
 * not known until the append returns. The alternatives were INDIRECT("P"&ROW())
 * formulas, unreadable when Ty clicks the cell, or guessing the target row from
 * the grid length, which races against Ty typing. Batch pays the same two calls
 * however many rows it writes.
 *
 * USER_ENTERED is required. Under RAW a formula is stored as the literal text
 * '=SUM(...)' and a date as the string '9/7/2026', and both look right until
 * something tries to add them up.
 *
 * The guard is the sheet itself, not a local flag: every stock number is
 * checked against the grid read at the top of this call. A sheet_synced_at
 * column was considered and rejected — it is a second source of truth that can
 * disagree with the sheet, and the lookup is already happening here.
 */
export async function syncIntakeRows(vehicles: IntakeVehicle[]): Promise<SyncResult> {
  const appended: SyncResult['appended'] = [];
  const skipped: SyncResult['skipped'] = [];
  if (vehicles.length === 0) return { appended, updated: [], skipped };

  const grid = await readGrid();
  if (grid.length === 0) throw new Error('The intake sheet is empty — no header row to write under.');
  const col = locate(grid[0]);
  const width = grid[0].length;

  // Where a stock number already sits, so a re-save updates that row instead
  // of duplicating the car.
  const onSheet = new Map<string, number>();
  let maxLabel = 0;
  for (let i = 1; i < grid.length; i++) {
    const stock = cell(grid[i], col.stock).toUpperCase();
    if (stock) onSheet.set(stock, i + 1);
    const label = Number(cell(grid[i], col.label));
    if (Number.isInteger(label) && label > maxLabel) maxLabel = label;
  }

  const toWrite: { vehicle: IntakeVehicle; stock: string }[] = [];
  const toUpdate: { vehicle: IntakeVehicle; stock: string; row: number }[] = [];
  const seen = new Set<string>();
  for (const v of vehicles) {
    const stock = (v.stock_number ?? '').trim();
    if (!stock) {
      skipped.push({ stockNumber: '', reason: 'No stock number — nothing to key the row on.' });
      continue;
    }
    const key = stock.toUpperCase();
    // Also catches the same car twice inside one batch, which the grid cannot
    // see because none of these rows exist yet.
    if (seen.has(key)) {
      skipped.push({ stockNumber: stock, reason: 'Listed twice in the same request.' });
      continue;
    }
    seen.add(key);
    const existing = onSheet.get(key);
    if (existing) {
      toUpdate.push({ vehicle: v, stock, row: existing });
    } else {
      toWrite.push({ vehicle: v, stock });
    }
  }

  const auth = client();

  // ---- Append: rows not on the sheet yet. ----
  if (toWrite.length > 0) {
    await appendRows(auth, toWrite, maxLabel, col, width, appended);
  }

  // ---- Update: rows already there, one batchUpdate for every changed cell. ----
  const changes = toUpdate.map(({ vehicle, stock, row }) => ({
    stock, row, cells: buildUpdateCells(vehicle, grid[row - 1] ?? [], col, width),
  }));
  const data = changes.flatMap(({ row, cells }) =>
    cells.map((c) => ({ range: a1(c.column, row), values: [[c.value]] })),
  );
  if (data.length > 0) {
    await auth.fetch({
      url: `${API}/${SHEET_ID}/values:batchUpdate`,
      method: 'POST',
      data: { valueInputOption: 'USER_ENTERED', data },
    });
  }
  // Reported even at 0 cells: a sync that wrote nothing must still say it
  // ran, or it looks like a sync that did not.
  const updated = changes.map(({ stock, row, cells }) => ({ stockNumber: stock, row, cells: cells.length }));

  return { appended, updated, skipped };
}

async function appendRows(
  auth: JWT,
  toWrite: { vehicle: IntakeVehicle; stock: string }[],
  maxLabel: number,
  col: IntakeColumns,
  width: number,
  appended: SyncResult['appended'],
): Promise<void> {
  const values = toWrite.map(({ vehicle }, i) =>
    buildIntakeRow(vehicle, String(maxLabel + 1 + i), col, width),
  );

  // OVERWRITE (the default) rather than INSERT_ROWS: append lands after the last
  // row CONTAINING DATA, and it only ever writes past that, so nothing can be
  // overwritten. INSERT_ROWS would shift the grid under anyone reading.
  //
  // "Past the data" is not the same as "past the last car". Seven stale #REF!
  // formulas sat below row 196 until 2026-09-10 and would have pushed the first
  // appended car to row 204, leaving a gap. A formula is data. If appends ever
  // start landing far below the last car, sweep for formulas before assuming
  // this is broken.
  const res = await auth.fetch<{ updates?: { updatedRange?: string } }>({
    url: `${API}/${SHEET_ID}/values/${encodeURIComponent(SHEET_NAME)}:append?valueInputOption=USER_ENTERED`,
    method: 'POST',
    data: { values },
  });

  const firstRow = firstRowOf(res.data.updates?.updatedRange);
  if (firstRow === null) {
    throw new Error(
      'The rows were appended but the sheet did not say where. Open the sheet ' +
        'and add the Total Into Car and profit formulas to the new rows by hand.',
    );
  }

  const data = toWrite.flatMap((_, i) =>
    buildFormulaCells(col, firstRow + i).map((f) => ({
      range: a1(f.column, firstRow + i),
      values: [[f.formula]],
    })),
  );
  await auth.fetch({
    url: `${API}/${SHEET_ID}/values:batchUpdate`,
    method: 'POST',
    data: { valueInputOption: 'USER_ENTERED', data },
  });

  toWrite.forEach(({ stock }, i) => appended.push({ stockNumber: stock, row: firstRow + i }));
}

/**
 * First row number out of an updatedRange like "'Copy of car intake'!A197:Y199".
 * Anchored to the '!' so a sheet name containing digits cannot be read as the
 * row — 'Copy of car intake 2' would otherwise match first.
 */
export function firstRowOf(updatedRange: string | undefined): number | null {
  const match = /![A-Z]+(\d+)/.exec(updatedRange ?? '');
  return match ? Number(match[1]) : null;
}
