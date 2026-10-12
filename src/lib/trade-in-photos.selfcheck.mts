// src/lib/trade-in-photos.selfcheck.mts — `npm run check:trade-in-photos`
// Covers the path rules that keep a forged request from attaching a file the
// token route never issued, and pins the two trade-in route fixes
// (lead_type spelling, contact_consent) so they can't regress silently.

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

console.log('trade-in-photos.selfcheck — ok');
