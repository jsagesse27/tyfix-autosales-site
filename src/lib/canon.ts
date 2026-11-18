// Ty's sheet spells makes and sources many ways ("chevy"/"Chevrolet",
// "Adesa li"/"Adesa LI"/"Adesa"). Folded at read time so every count and
// group is right; the sheet itself is never rewritten.
// Pure, no app imports: `npm run check:canon`.

/**
 * Copied from JOVIS `scripts/stock_match.py` MAKE_ALIASES (2026-11-13).
 * Change both together, or the admin and the JOVIS report group makes differently.
 */
const MAKE_ALIASES: Record<string, string> = {
  benz: 'mercedes-benz', mercedes: 'mercedes-benz',
  merecedes: 'mercedes-benz', 'me/be': 'mercedes-benz',
  chevy: 'chevrolet', chrlyser: 'chrysler', chrylser: 'chrysler',
  mitsubushi: 'mitsubishi', vw: 'volkswagen', land: 'land rover',
};

/** Lowercase canonical make, exactly as JOVIS's canon_make(). */
export function canonMake(value: string | null | undefined): string {
  const v = (value ?? '').trim().toLowerCase();
  return MAKE_ALIASES[v] ?? v;
}

const UPPER_MAKES = new Set(['bmw', 'gmc']);
const titleCase = (s: string) => s.replace(/(^|[\s-])([a-z])/g, (_, sep: string, c: string) => sep + c.toUpperCase());

/** A make for the screen: "chevy" → "Chevrolet", "bmw" → "BMW". Grouping still uses canonMake. */
export function displayMake(value: string | null | undefined): string {
  const m = canonMake(value);
  return UPPER_MAKES.has(m) ? m.toUpperCase() : titleCase(m);
}

/** Source groups Suave confirmed on 2026-11-08 (Phase 3 plan, Open Question 3). Keys are lowercased, spaces collapsed. */
const SOURCE_GROUPS: Record<string, string[]> = {
  Adesa: ['adesa li', 'adesa'],
  Nepa: ['nepa'],
  'Mike wholesale': ['mike wholesale'],
  'John wholesale': ['john wholesale', 'john wholesaler'],
  Sonny: ['sonny', 'sonny wholesale', 'sonny wholesaler'],
  'Staten Island wholesale': ['staten island wholesaler', 'staten wholesaler', 'staten wholesale ufi'],
  'Police auction': ['police auction'],
  'Facebook Marketplace': ['marketplace', 'fb marketplace', 'fb', 'fb marketplace/ junkyard wholesaler'],
  Tow: ['showtime tow', 'tow guy'],
  Other: ['luke wholesale', 'barry wholesale', 'trade in'],
};
const SOURCE_ALIASES = new Map(Object.entries(SOURCE_GROUPS).flatMap(([group, spellings]) => spellings.map((s) => [s, group] as const)));

/**
 * One name per source. "Ig client : <anything>" folds to "IG client", so
 * whatever was typed after the colon (once, a phone number) never shows.
 * shortcut: an unknown spelling passes through title-cased, with "wholesaler" read as "wholesale"; add it to SOURCE_GROUPS once Suave places it.
 */
export function canonSource(value: string | null | undefined): string | null {
  const key = (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!key) return null;
  if (key.startsWith('ig client')) return 'IG client';
  return SOURCE_ALIASES.get(key) ?? titleCase(key.replace(/\bwholesaler\b/g, 'wholesale'));
}
