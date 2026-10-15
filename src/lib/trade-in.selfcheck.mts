// src/lib/trade-in.selfcheck.mts — `npm run check:trade-in`
// Covers both trade-in modules: the photo path rules that keep a forged
// request from attaching a file the token route never issued, and the form
// rules in trade-in.ts that the route trusts. Also pins the route fixes
// (lead_type spelling, contact_consent, validateTradeIn) and the page copy.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MAX_TRADE_IN_PHOTOS,
  isSubmissionId,
  leadPhotoPaths,
  photoPath,
  photoPathsFrom,
} from './trade-in-photos.ts';
import {
  TITLE_LOAN,
  VIN_CHECK,
  tradeInMessage,
  tradeInSubject,
  validateTradeIn,
} from './trade-in.ts';

const id = randomUUID();

// Submission ids: server-made UUIDs only.
assert.ok(isSubmissionId(id));
for (const bad of ['', '../x', 'abc', 123, null, `${id}/`, `${id}/../other`]) {
  assert.equal(isSubmissionId(bad), false, `isSubmissionId accepted ${JSON.stringify(bad)}`);
}

// A listing becomes sorted paths; anything the token route could not issue is dropped.
assert.deepEqual(
  photoPathsFrom(id, ['3.jpg', '0.jpg', '10.jpg', 'x.png', '.emptyFolderPlaceholder', '1.jpg', '2.JPG']),
  [photoPath(id, 0), photoPath(id, 1), photoPath(id, 3)],
);

// Single digit names and the cap agree: ten names, ten paths.
const ten = Array.from({ length: 10 }, (_, n) => `${n}.jpg`);
assert.equal(photoPathsFrom(id, ten).length, MAX_TRADE_IN_PHOTOS);

// Reading a lead's photos tolerates any extra_data shape.
assert.deepEqual(leadPhotoPaths(null), []);
assert.deepEqual(leadPhotoPaths({ vin: 'x' }), []);
assert.deepEqual(leadPhotoPaths({ photos: 'nope' }), []);
assert.deepEqual(leadPhotoPaths({ photos: ['a/0.jpg', 7, 'a/1.jpg'] }), ['a/0.jpg', 'a/1.jpg']);

// The route saves the spelling the admin reads, and records consent.
const route = readFileSync(join(import.meta.dirname, '../app/api/trade-in/route.ts'), 'utf8');
assert.ok(route.includes("lead_type: 'trade-in'"), "api/trade-in must save lead_type 'trade-in'");
assert.ok(!route.includes("'trade_in'"), "api/trade-in still contains the old 'trade_in' spelling");
assert.ok(route.includes('contact_consent: true'), 'api/trade-in must save contact_consent: true');


// The form rules. valid() is a complete, correct body; each case breaks one thing.
const valid = (): Record<string, unknown> => ({
  vin: '1HGCM82633A004352', year: '2003', make: 'Honda', model: 'Accord', mileage: '120,000',
  title: TITLE_LOAN, loanPayoff: '1,500', titleStatus: 'Clean', keys: 'Yes', runs: 'Runs and drives',
  warningLights: ['None'], majorProblems: ['None'], modifications: 'All stock (factory)', modificationDetails: 'ignored', reasonForSelling: ['Need cash fast'],
  sellTimeline: 'This week', otherOffers: 'Yes', otherOfferFrom: 'CarMax', otherOfferAmount: '2200',
  askingPrice: '$3,000',
});
const ok = (body: Record<string, unknown>) => {
  const r = validateTradeIn(body);
  assert.ok(r.ok, `expected ok, got ${JSON.stringify(r)}`);
  return r.data;
};
const rejects = (patch: Record<string, unknown>, error: string) => {
  const r = validateTradeIn({ ...valid(), ...patch });
  assert.deepEqual(r, { ok: false, error }, `patch ${JSON.stringify(patch)}`);
};

const d = ok(valid());
assert.equal(d.askingPrice, 3000);
assert.equal(d.mileage, 120000);
assert.equal(d.loanPayoff, 1500);
assert.equal(d.otherOfferAmount, 2200);
assert.equal(d.majorProblems, 'None');

const BAD_VIN = 'VINs are 17 letters and numbers (no I, O or Q). Fix it or leave it blank.';
rejects({ vin: '1HGCM82633A00435' }, BAD_VIN);
rejects({ vin: '1HGCM82633A0O4352' }, BAD_VIN);
rejects({ askingPrice: undefined }, 'Enter the dollar amount you want for the car.');
rejects({ askingPrice: 'make me an offer' }, 'Enter the dollar amount you want for the car.');
rejects({ askingPrice: '0' }, 'Enter the dollar amount you want for the car.');
rejects({ title: 'Stolen' }, 'Please answer every question.');
rejects({ majorProblems: [] }, 'Pick the problems, or None.');
rejects({ majorProblems: ['None', 'Engine'] }, 'Pick the problems, or None.');
rejects({ majorProblems: ['Spaceship'] }, 'Pick the problems, or None.');
rejects({ reasonForSelling: ['Other'], reasonDetail: '' }, "Tell us the reason you're selling.");
rejects({ reasonForSelling: [] }, 'Please answer every question.');
rejects({ modifications: undefined }, 'Please answer every question.');
rejects({ modifications: 'Rocket boosters' }, 'Please answer every question.');
rejects({ modifications: 'A few modifications', modificationDetails: '' }, "Tell us what's been modified.");
assert.equal(ok(valid()).modificationDetails, '', 'a stock car keeps no modification text');
const modded = ok({ ...valid(), modifications: 'A few modifications', modificationDetails: 'Aftermarket exhaust' });
assert.ok(tradeInMessage(modded, 0).includes('Modifications: A few modifications (Aftermarket exhaust)'));
rejects({ reasonForSelling: 'Need cash fast' }, 'Please answer every question.');
rejects({ warningLights: [] }, 'Pick the warning lights, or None.');
rejects({ warningLights: ['None', 'ABS'] }, 'Pick the warning lights, or None.');
rejects({ warningLights: ['Disco ball'] }, 'Pick the warning lights, or None.');
rejects({ warningLights: ['Other'] }, 'Tell us which other warning light is on.');

// Several lights and several reasons are joined for the lead; Other's text rides along.
const many = ok({ ...valid(), warningLights: ['Check engine', 'Other'], warningLightsOther: 'Transmission',
  reasonForSelling: ['Need cash fast', 'Moving'] });
assert.equal(many.warningLights, 'Check engine, Other');
assert.equal(many.warningLightsOther, 'Transmission');
assert.equal(many.reasonForSelling, 'Need cash fast, Moving');
assert.ok(tradeInMessage(many, 0).includes('Warning lights: Check engine, Other (other: Transmission)'));
assert.equal(ok({ ...valid(), warningLights: ['ABS'], warningLightsOther: 'ignored' }).warningLightsOther, '');

assert.equal(ok({ ...valid(), reasonForSelling: ['Other'], reasonDetail: 'Divorce' }).reasonDetail, 'Divorce');
assert.equal(ok({ ...valid(), title: 'In hand, in my name' }).loanPayoff, null);
const noOffers = ok({ ...valid(), otherOffers: 'No' });
assert.equal(noOffers.otherOfferFrom, '');
assert.equal(noOffers.otherOfferAmount, null);
assert.equal(ok({ ...valid(), vinCheck: 'trust me' }).vinCheck, VIN_CHECK.typed);
assert.equal(ok({ ...valid(), vinCheck: VIN_CHECK.edited }).vinCheck, VIN_CHECK.edited);
// No VIN is allowed, and the lead says so whatever the browser claimed.
const noVin = ok({ ...valid(), vin: '', vinCheck: VIN_CHECK.confirmed });
assert.equal(noVin.vin, '');
assert.equal(noVin.vinCheck, VIN_CHECK.none);
assert.ok(tradeInMessage(noVin, 0).includes('VIN: Not given'));
assert.equal(ok({ ...valid(), vin: '1HGCM82633A004352', vinCheck: VIN_CHECK.none }).vinCheck, VIN_CHECK.typed);

assert.ok(tradeInMessage(d, 0).startsWith('SELLER:\nAsking: $3,000'));
assert.ok(tradeInSubject(d).endsWith('· asks $3,000'));

// The route validates through the shared rules and keeps the consent guard.
assert.ok(route.includes('validateTradeIn('), 'api/trade-in must validate with validateTradeIn()');
assert.ok(route.includes('consent !== true'), 'api/trade-in lost its consent guard');

// Nothing promises a quote the seller never sees.
const form = readFileSync(join(import.meta.dirname, '../components/public/TradeInCalculator.tsx'), 'utf8');
assert.ok(!form.includes('Instant Quote'), 'the form still promises an instant quote');
const page = readFileSync(join(import.meta.dirname, '../app/trade-in/page.tsx'), 'utf8');
assert.ok(!/lowball/i.test(page), 'the trade-in page still promises no lowball quotes');

console.log('trade-in.selfcheck — ok');
