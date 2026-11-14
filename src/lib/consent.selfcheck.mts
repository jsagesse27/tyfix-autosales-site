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

// Every public .tsx under src/, not only components/public: the /autoconnect page form
// lived in src/app and slipped past this check (found 2026-11-13). The admin is not public.
const src = join(import.meta.dirname, '..');
const publicTsx = (readdirSync(src, { recursive: true }) as string[])
  .filter((f) => f.endsWith('.tsx') && !/(^|\/)admin\//.test(f))
  .map((f) => ({ f, text: readFileSync(join(src, f), 'utf8') }));
const telForms = publicTsx.filter(({ text }) => text.includes('type="tel"'));
assert.ok(telForms.length >= 7, `expected at least 7 phone-collecting forms, found ${telForms.length}`);
for (const { f, text } of telForms) {
  assert.ok(text.includes('<ConsentCheckbox'), `${f} collects a phone but renders no <ConsentCheckbox>`);
}

// Leads enter only through server routes: the public insert policy is dropped (20261113_01),
// so a browser insert would fail, and before that it skipped Turnstile and the rate limiter.
for (const { f, text } of publicTsx) {
  assert.ok(!(text.includes("'use client'") && /from\(['"]leads['"]\)\s*\.insert/.test(text)), `${f} inserts into leads from the browser; post to an /api route`);
}

for (const r of ['leads', 'trade-in', 'appointments', 'autoconnect', 'subscribers']) {
  const src = readFileSync(join(import.meta.dirname, `../app/api/${r}/route.ts`), 'utf8');
  assert.ok(/consent\s*!==\s*true/.test(src), `api/${r} must reject a body without consent === true`);
}

console.log(`consent.selfcheck — ok (${telForms.length} forms, 5 routes)`);
