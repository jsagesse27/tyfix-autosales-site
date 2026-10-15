// Trade-in form: the questions, their allowed answers and the one validator
// the route trusts. No app imports, so trade-in.selfcheck.mts runs under
// bare node.
//
// Option values are the labels the seller sees. The admin prints them as
// they are, so there is no mapping table to keep in sync, and the server
// rejects anything outside these lists.

export const TITLE_OPTIONS = ['In hand, in my name', 'In hand, not in my name', 'Lost or missing', 'Bank holds it (I still owe money)'] as const;
export const TITLE_LOAN = TITLE_OPTIONS[3];
export const TITLE_STATUS_OPTIONS = ['Clean', 'Salvage or rebuilt', 'Not sure'] as const;
export const KEYS_OPTIONS = ['Yes', 'No'] as const;
export const RUNS_OPTIONS = ['Runs and drives', 'Runs, not safe to drive', "Doesn't start"] as const;
export const WARNING_OPTIONS = [
  'Check engine', 'ABS', 'Airbag', 'Battery or charging', 'Oil pressure', 'Engine temperature',
  'Brake warning', 'Tire pressure', 'Traction control', 'None', 'Other',
] as const;
export const WARNING_NONE = 'None';
export const WARNING_OTHER = 'Other';
export const PROBLEM_OPTIONS = ['Engine', 'Transmission', 'Frame damage', 'Flood damage', 'None'] as const;
export const PROBLEM_NONE = 'None';
export const MOD_OPTIONS = ['All stock (factory)', 'A few modifications', 'Heavily modified'] as const;
export const MOD_STOCK = MOD_OPTIONS[0];
export const REASON_OPTIONS = ['Need cash fast', "Repairs I can't afford", 'Behind on payments', 'Moving', 'Bought another car', "Just seeing what it's worth", 'Other'] as const;
export const REASON_OTHER = 'Other';
export const TIMELINE_OPTIONS = ['Today', 'This week', 'This month', 'No rush'] as const;
export const OFFERS_OPTIONS = ['Yes', 'No'] as const;

/** 17 characters, no I, O or Q. Stricter than vpic.validateVin, which the admin uses for older VINs. */
export const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;

export function cleanVin(v: unknown): string {
  return typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
}

/** "$3,000" → 3000, "3000.50" → 3000. Null for empty or zero; callers check the range. */
export function parseDollars(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && Math.round(v) > 0 ? Math.round(v) : null;
  if (typeof v !== 'string') return null;
  const digits = v.split('.')[0].replace(/\D/g, '');
  const n = digits ? Number(digits) : 0;
  return n > 0 ? n : null;
}

export const MAX_PRICE = 1_000_000;

/** Shown in the admin Seller box and kept out of the detail tiles. */
export const SELLER_KEYS = ['askingPrice', 'reasonForSelling', 'reasonDetail', 'sellTimeline', 'otherOffers', 'otherOfferFrom', 'otherOfferAmount'] as const;

export const VIN_CHECK = {
  confirmed: 'Decoded, confirmed by seller',
  edited: 'Decoded, edited by seller',
  typed: 'Not decoded, typed by seller',
  none: 'No VIN, typed by seller',
} as const;

export type TradeInData = {
  vin: string; year: string; make: string; model: string; trim: string; mileage: number; vinCheck: string;
  engine: string; body_type: string; transmission: string; fuel_type: string; drivetrain: string; cylinders: string; doors: string;
  title: string; loanPayoff: number | null; titleStatus: string; keys: string; runs: string;
  warningLights: string; warningLightsOther: string;
  majorProblems: string; modifications: string; modificationDetails: string; carNotes: string;
  reasonForSelling: string; reasonDetail: string; sellTimeline: string;
  otherOffers: string; otherOfferFrom: string; otherOfferAmount: number | null; askingPrice: number;
};

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const oneOf = (v: unknown, list: readonly string[]) => (typeof v === 'string' && list.includes(v) ? v : '');
const inRange = (n: number | null, max: number) => (n !== null && n >= 1 && n <= max ? n : null);

/** A multi-select answer: at least one listed option, and `none` (if given) only on its own. Null when invalid. */
function pickMany(raw: unknown, list: readonly string[], none?: string): string[] | null {
  const picked = Array.isArray(raw) ? [...new Set(raw)] : [];
  if (!picked.length || !picked.every((p) => typeof p === 'string' && list.includes(p))) return null;
  if (none && picked.includes(none) && picked.length > 1) return null;
  return picked as string[];
}

export function validateTradeIn(body: Record<string, unknown>): { ok: true; data: TradeInData } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });

  // The VIN is optional so a seller without it still sends the lead; one
  // that is given must be a real 17-character VIN.
  const vin = cleanVin(body.vin);
  if (vin && !VIN_RE.test(vin)) return fail('VINs are 17 letters and numbers (no I, O or Q). Fix it or leave it blank.');

  const year = text(body.year, 4);
  const make = text(body.make, 50);
  const model = text(body.model, 50);
  if (!/^\d{4}$/.test(year) || !make || !model) return fail('Year, make and model are required.');

  const mileage = inRange(parseDollars(body.mileage), 999_999);
  if (mileage === null) return fail('Enter the mileage.');

  const vinCheck = !vin ? VIN_CHECK.none : oneOf(body.vinCheck, [VIN_CHECK.confirmed, VIN_CHECK.edited, VIN_CHECK.typed]) || VIN_CHECK.typed;

  const title = oneOf(body.title, TITLE_OPTIONS);
  const titleStatus = oneOf(body.titleStatus, TITLE_STATUS_OPTIONS);
  const keys = oneOf(body.keys, KEYS_OPTIONS);
  const runs = oneOf(body.runs, RUNS_OPTIONS);
  const sellTimeline = oneOf(body.sellTimeline, TIMELINE_OPTIONS);
  const otherOffers = oneOf(body.otherOffers, OFFERS_OPTIONS);
  if (!title || !titleStatus || !keys || !runs || !sellTimeline || !otherOffers) {
    return fail('Please answer every question.');
  }

  let loanPayoff: number | null = null;
  if (title === TITLE_LOAN && body.loanPayoff !== undefined && body.loanPayoff !== '') {
    loanPayoff = inRange(parseDollars(body.loanPayoff), MAX_PRICE);
    if (loanPayoff === null) return fail('Enter the payoff as a dollar amount, or leave it blank.');
  }

  const lights = pickMany(body.warningLights, WARNING_OPTIONS, WARNING_NONE);
  if (!lights) return fail('Pick the warning lights, or None.');
  const warningLightsOther = lights.includes(WARNING_OTHER) ? text(body.warningLightsOther, 100) : '';
  if (lights.includes(WARNING_OTHER) && !warningLightsOther) return fail('Tell us which other warning light is on.');

  const problems = pickMany(body.majorProblems, PROBLEM_OPTIONS, PROBLEM_NONE);
  if (!problems) return fail('Pick the problems, or None.');

  const modifications = oneOf(body.modifications, MOD_OPTIONS);
  if (!modifications) return fail('Please answer every question.');
  const modificationDetails = modifications === MOD_STOCK ? '' : text(body.modificationDetails, 500);
  if (modifications !== MOD_STOCK && !modificationDetails) return fail("Tell us what's been modified.");

  const reasons = pickMany(body.reasonForSelling, REASON_OPTIONS);
  if (!reasons) return fail('Please answer every question.');
  const reasonDetail = text(body.reasonDetail, 1000);
  if (reasons.includes(REASON_OTHER) && !reasonDetail) return fail("Tell us the reason you're selling.");

  let otherOfferFrom = '';
  let otherOfferAmount: number | null = null;
  if (otherOffers === 'Yes') {
    otherOfferFrom = text(body.otherOfferFrom, 100);
    if (body.otherOfferAmount !== undefined && body.otherOfferAmount !== '') {
      otherOfferAmount = inRange(parseDollars(body.otherOfferAmount), MAX_PRICE);
      if (otherOfferAmount === null) return fail('Enter the other offer as a dollar amount, or leave it blank.');
    }
  }

  const askingPrice = inRange(parseDollars(body.askingPrice), MAX_PRICE);
  if (askingPrice === null) return fail('Enter the dollar amount you want for the car.');

  return {
    ok: true,
    data: {
      vin, year, make, model, trim: text(body.trim, 50), mileage, vinCheck,
      engine: text(body.engine, 100), body_type: text(body.body_type, 50), transmission: text(body.transmission, 50),
      fuel_type: text(body.fuel_type, 50), drivetrain: text(body.drivetrain, 50), cylinders: text(body.cylinders, 10), doors: text(body.doors, 5),
      title, loanPayoff, titleStatus, keys, runs,
      warningLights: lights.join(', '), warningLightsOther,
      majorProblems: problems.join(', '), modifications, modificationDetails, carNotes: text(body.carNotes, 2000),
      reasonForSelling: reasons.join(', '), reasonDetail, sellTimeline, otherOffers, otherOfferFrom, otherOfferAmount, askingPrice,
    },
  };
}

const usd = (n: number) => `$${n.toLocaleString('en-US')}`;

/** The lead text, seller first, so wherever it's read motivation comes before the car. */
export function tradeInMessage(d: TradeInData, photoCount: number): string {
  const offers = d.otherOffers === 'Yes'
    ? ['Yes', d.otherOfferFrom, d.otherOfferAmount !== null ? usd(d.otherOfferAmount) : ''].filter(Boolean).join(', ')
    : 'No';
  const lines = [
    'SELLER:',
    `Asking: ${usd(d.askingPrice)}`,
    `Reason: ${d.reasonForSelling}${d.reasonDetail ? ` (${d.reasonDetail})` : ''}`,
    `Timeline: ${d.sellTimeline}`,
    `Other offers: ${offers}`,
    '',
    'VEHICLE:',
    `${d.year} ${d.make} ${d.model} ${d.trim}`.trim(),
    d.vin ? `VIN: ${d.vin} (${d.vinCheck})` : 'VIN: Not given (ask for it)',
    `Mileage: ${d.mileage.toLocaleString('en-US')}`,
    '',
    'CAN WE BUY IT:',
    `Title: ${d.title}${d.loanPayoff !== null ? ` (payoff about ${usd(d.loanPayoff)})` : ''}`,
    `Title status: ${d.titleStatus}`,
    `Keys: ${d.keys}`,
    `Runs: ${d.runs}`,
    `Warning lights: ${d.warningLights}${d.warningLightsOther ? ` (other: ${d.warningLightsOther})` : ''}`,
    `Major problems: ${d.majorProblems}`,
    `Modifications: ${d.modifications}${d.modificationDetails ? ` (${d.modificationDetails})` : ''}`,
    `Photos: ${photoCount ? `${photoCount} attached (open the lead in admin)` : 'None'}`,
    '',
    'ABOUT THE CAR:',
    d.carNotes || 'Nothing added',
  ];
  if (d.engine || d.body_type || d.transmission || d.drivetrain) {
    lines.push('', 'DECODED SPECS:',
      `Engine: ${d.engine || 'N/A'}`, `Body: ${d.body_type || 'N/A'}`, `Trans: ${d.transmission || 'N/A'}`,
      `Drive: ${d.drivetrain || 'N/A'}`, `Fuel: ${d.fuel_type || 'N/A'}`, `Cylinders: ${d.cylinders || 'N/A'}`, `Doors: ${d.doors || 'N/A'}`);
  }
  return lines.join('\n');
}

/** Goes in vehicle_of_interest, which the admin list shows in bold. */
export function tradeInSubject(d: TradeInData): string {
  return `Trade-In: ${d.year} ${d.make} ${d.model}`.trim() + ` · asks ${usd(d.askingPrice)}`;
}
