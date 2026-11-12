// New York wall-clock helpers. Appointments are stored as New York local text
// (`preferred_date` "YYYY-MM-DD", `preferred_time` "10:00 AM"); "today" for the
// lights and the badge is New York's today. Pure, no app imports, so the
// self-check runs under bare node: `npm run check:ny-time`.

const TZ = 'America/New_York';

const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

/** New York calendar date of an instant, as YYYY-MM-DD. */
export function nyDateKey(d: Date): string {
  return dateFmt.format(d);
}

/** YYYY-MM-DD shifted by whole days (calendar math, no time zone involved). */
export function addDaysKey(key: string, days: number): string {
  const [y, m, d] = parseKey(key);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** "10:00 AM" / "12:30 PM" → hours (0–23) and minutes. Throws on anything else. */
export function parseTime12(text: string): { h: number; m: number } {
  const match = /^\s*(\d{1,2}):(\d{2})\s*([AaPp][Mm])\s*$/.exec(text);
  if (!match) throw new RangeError(`Not a 12-hour time: "${text}"`);
  const h12 = Number(match[1]);
  const m = Number(match[2]);
  if (h12 < 1 || h12 > 12 || m > 59) throw new RangeError(`Not a 12-hour time: "${text}"`);
  const pm = match[3].toUpperCase() === 'PM';
  return { h: (h12 % 12) + (pm ? 12 : 0), m };
}

/** The UTC instant of a New York wall-clock date and time. DST-safe. */
export function nyLocalToUtc(dateKey: string, time12: string): Date {
  const [y, mo, d] = parseKey(dateKey);
  const { h, m } = parseTime12(time12);
  const wallAsUtc = Date.UTC(y, mo - 1, d, h, m);
  // Offset of New York from UTC at a guess, then again at the corrected instant,
  // so a time near a DST change uses the offset in force at that time.
  let t = wallAsUtc - offsetMs(new Date(wallAsUtc));
  t = wallAsUtc - offsetMs(new Date(t));
  return new Date(t);
}

/** The instant New York's current day ends (next local midnight). */
export function nyEndOfDay(now: Date): Date {
  return nyLocalToUtc(addDaysKey(nyDateKey(now), 1), '12:00 AM');
}

function offsetMs(at: Date): number {
  const p = Object.fromEntries(partsFmt.formatToParts(at).map((x) => [x.type, x.value]));
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return wall - Math.floor(at.getTime() / 1000) * 1000;
}

function parseKey(key: string): [number, number, number] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) throw new RangeError(`Not a YYYY-MM-DD date: "${key}"`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}
