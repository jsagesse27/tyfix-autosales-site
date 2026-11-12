// src/lib/quo.selfcheck.mts — `npm run check:quo`
import assert from 'node:assert/strict';
import { toE164, quoCallUrl, quoTextUrl, telUrl, smsUrl } from './quo.ts';

assert.equal(toE164('(929) 822-6401'), '+19298226401');
assert.equal(toE164('1-929-822-6401'), '+19298226401');
assert.equal(toE164('+1 929 822 6401'), '+19298226401');
assert.equal(toE164('822-6401'), null);
assert.equal(toE164(''), null);
assert.equal(toE164(null), null);

assert.equal(
  quoCallUrl('(347) 555-0101', '(929) 822-6401'),
  'openphone://dial?number=%2B13475550101&from=%2B19298226401&action=call',
);
// A blank company number leaves `from` off, so Quo uses its selected line.
assert.equal(quoCallUrl('347-555-0101', ''), 'openphone://dial?number=%2B13475550101&action=call');
assert.equal(
  quoTextUrl('347 555 0101', '929-822-6401', 'Hi, it’s TyFix & co'),
  'openphone://message?number=%2B13475550101&from=%2B19298226401&text=Hi%2C+it%E2%80%99s+TyFix+%26+co',
);
assert.equal(quoCallUrl('not a phone'), null);

assert.equal(telUrl('(347) 555-0101'), 'tel:+13475550101');
assert.equal(smsUrl('555-0101'), 'sms:5550101');

console.log('quo: all checks passed');
