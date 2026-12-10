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

// The bot trap: a name autofill can't map and display:none, never moved off-screen.
// `company_url` positioned off-screen got autofilled and dropped real leads (2026-12-10).
const limiter = readFileSync(join(import.meta.dirname, 'rate-limiter.ts'), 'utf8');
assert.ok(limiter.includes('body?.hp_trap'), 'isBotHoneypot must read hp_trap, the name the forms send');
for (const { f, text } of publicTsx) {
  assert.ok(!/company_url|-9999px/.test(text), `${f} brings back the autofill-prone trap (company_url or off-screen)`);
  // Whole <input … /> tags: an arrow function's `=>` would end a [^>]* match early.
  for (const input of (text.match(/<input\b(?:(?!\/>)[\s\S])*\/>/g) ?? []).filter((t) => t.includes('name="hp_trap"'))) {
    assert.ok(/className="hidden"/.test(input), `${f}: the hp_trap input must be className="hidden" (display:none)`);
  }
}

for (const r of ['leads', 'trade-in', 'appointments', 'autoconnect', 'subscribers']) {
  const src = readFileSync(join(import.meta.dirname, `../app/api/${r}/route.ts`), 'utf8');
  assert.ok(/consent\s*!==\s*true/.test(src), `api/${r} must reject a body without consent === true`);
}

console.log(`consent.selfcheck — ok (${telForms.length} forms, 5 routes)`);
