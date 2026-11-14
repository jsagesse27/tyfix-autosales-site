// src/lib/canon.selfcheck.mts — `npm run check:canon`
import assert from 'node:assert/strict';
import { canonMake, displayMake, canonSource } from './canon.ts';

// Makes: every JOVIS alias, case and whitespace, unknown pass-through.
const makes: [string, string][] = [
  ['benz', 'mercedes-benz'], ['mercedes', 'mercedes-benz'], ['Merecedes', 'mercedes-benz'], ['me/be', 'mercedes-benz'],
  ['Chevy', 'chevrolet'], ['chevrolet', 'chevrolet'], ['Chrlyser', 'chrysler'], ['chrylser', 'chrysler'],
  ['mitsubushi', 'mitsubishi'], ['VW', 'volkswagen'], ['land', 'land rover'], ['  Nissan ', 'nissan'], ['Maserati', 'maserati'],
];
for (const [raw, want] of makes) assert.equal(canonMake(raw), want, raw);
assert.equal(canonMake(null), '');
assert.equal(displayMake('chevy'), 'Chevrolet');
assert.equal(displayMake('bmw'), 'BMW');
assert.equal(displayMake('gmc'), 'GMC');
assert.equal(displayMake('benz'), 'Mercedes-Benz');
assert.equal(displayMake('land'), 'Land Rover');
assert.equal(displayMake('BMW'), 'BMW', 'Supabase makes stay right');

// Sources: the confirmed table, case and spacing, the IG variants, unknowns.
const sources: [string, string][] = [
  ['Adesa li', 'Adesa'], ['Adesa LI', 'Adesa'], ['Adesa Li', 'Adesa'], ['Adesa', 'Adesa'],
  ['Nepa', 'Nepa'], ['Mike Wholesale', 'Mike wholesale'],
  ['John wholesaler', 'John wholesale'], ['Sonny Wholesaler', 'Sonny'], ['sonny  wholesale', 'Sonny'],
  ['staten island wholesaler', 'Staten Island wholesale'], ['Staten wholesale ufi', 'Staten Island wholesale'],
  ['Police auction', 'Police auction'], ['Ig client', 'IG client'], ['IG Client', 'IG client'],
  ['Ig client : premomiles', 'IG client'], ['Ig client : 9297750746', 'IG client'],
  ['fb', 'Facebook Marketplace'], ['Fb marketplace', 'Facebook Marketplace'],
  ['fb marketplace/ junkyard wholesaler', 'Facebook Marketplace'], ['Marketplace', 'Facebook Marketplace'],
  ['Showtime tow', 'Tow'], ['Tow Guy', 'Tow'], ['luke wholesale', 'Other'], ['trade in', 'Other'],
  ['Pinky wholesale', 'Pinky Wholesale'], ['Pinky Wholesaler', 'Pinky Wholesale'], ['Deli Man', 'Deli Man'],
];
for (const [raw, want] of sources) assert.equal(canonSource(raw), want, raw);
assert.equal(canonSource(''), null);
assert.equal(canonSource('   '), null);
assert.equal(canonSource(null), null);

console.log('canon: all checks passed');
