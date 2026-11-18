// Server-only: appends Watchtower alerts and briefs to the "TyFix Watchtower"
// sheet in TyFix's Drive, which Ty's Jason bots read. Rows carry only the
// `jason` text the rules build without names, sources, buyers or VINs
// (the Lot cut), never the push text.
import { client, API } from './intake-sheet';

export type JasonRow = { kind: string; title: string; text: string };

let warned = false;

/** One row per item: Date | Kind | Title | Text. Silent no-op when JASON_FEED_SHEET_ID is unset. Never throws. */
export async function appendToJasonFeed(rows: JasonRow[], now = new Date()): Promise<void> {
  const id = process.env.JASON_FEED_SHEET_ID;
  if (!id) {
    if (!warned) console.warn('JASON_FEED_SHEET_ID is not set; the Jason feed is off.');
    warned = true;
    return;
  }
  if (!rows.length) return;
  const date = now.toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'short', timeStyle: 'short' });
  try {
    await client().fetch({
      url: `${API}/${encodeURIComponent(id)}/values/A1:D1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      method: 'POST',
      // RAW, not USER_ENTERED: these are words, and a text starting with "=" must never become a formula.
      data: { values: rows.map((r) => [date, r.kind, r.title, r.text]) },
    });
  } catch (e) {
    console.error('Jason feed append failed:', e instanceof Error ? e.message : 'unknown error');
  }
}
