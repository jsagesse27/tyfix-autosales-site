// src/lib/consent.selfcheck.mts — `npm run check:consent`
// Fails if the disclosure loses a required phrase, if any public form that
// collects a phone number stops rendering <ConsentCheckbox>, or if any route
// those forms post to stops rejecting an unconsented body. The form is not
// the trust boundary; anything can POST these routes.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONSENT_TEXT } from './consent.ts';

for (const phrase of [
  'text messages',
  'not a condition of purchase',
  'Message and data rates may apply',
  'Message frequency varies',
  'Reply STOP',
  'HELP',
]) {
  assert.ok(CONSENT_TEXT.includes(phrase), `CONSENT_TEXT no longer says "${phrase}"`);
}

const pub = join(import.meta.dirname, '../components/public');
const telForms = readdirSync(pub).filter((f) => readFileSync(join(pub, f), 'utf8').includes('type="tel"'));
assert.ok(telForms.length >= 6, `expected at least 6 phone-collecting forms, found ${telForms.length}`);
for (const f of telForms) {
  assert.ok(readFileSync(join(pub, f), 'utf8').includes('<ConsentCheckbox'), `${f} collects a phone but renders no <ConsentCheckbox>`);
}

for (const r of ['leads', 'trade-in', 'appointments', 'autoconnect', 'subscribers']) {
  const src = readFileSync(join(import.meta.dirname, `../app/api/${r}/route.ts`), 'utf8');
  assert.ok(/consent\s*!==\s*true/.test(src), `api/${r} must reject a body without consent === true`);
}

console.log(`consent.selfcheck — ok (${telForms.length} forms, 5 routes)`);
