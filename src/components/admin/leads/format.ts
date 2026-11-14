import { leadLight, type Light } from '@/lib/lead-rules';
import { nyDateKey, addDaysKey } from '@/lib/ny-time';
import type { Lead } from '@/lib/types';

export type InboxLead = Lead & {
  vehicle: { id: string; year: number | null; make: string | null; model: string | null; stock_number: string | null } | null;
};

const NY = 'America/New_York';
const dayFmt = new Intl.DateTimeFormat('en-US', { timeZone: NY, month: 'short', day: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-US', { timeZone: NY, hour: 'numeric', minute: '2-digit' });

export const fmtDay = (d: Date) => dayFmt.format(d);
export const fmtTime = (d: Date) => timeFmt.format(d);
export const fmtWhen = (iso: string) => `${dayFmt.format(new Date(iso))}, ${timeFmt.format(new Date(iso))}`;

export const TYPE_LABEL: Record<string, string> = {
  inquiry: 'Website',
  chatbot: 'Chatbot',
  'trade-in': 'Trade-in',
  autoconnect: 'AutoConnect',
  subscriber: 'Newsletter',
};

export const LIGHT_BG: Record<Light, string> = {
  green: 'bg-light-green',
  yellow: 'bg-light-yellow',
  red: 'bg-light-red',
};

export function carLine(lead: InboxLead): string {
  const v = lead.vehicle;
  if (v) return [[v.year, v.make, v.model].filter(Boolean).join(' '), v.stock_number].filter(Boolean).join(' · ');
  // The TRADE-IN chip already says it; the row has no room to repeat it.
  return (lead.vehicle_of_interest || '').replace(/^trade-in:\s*/i, '');
}

/** What the follow-up line says, matched to the lead's light. */
export function followUpText(lead: InboxLead, now: Date): string {
  if (lead.status === 'closed') return 'Handled · before new system';
  if (lead.lead_type === 'subscriber') return 'Newsletter sign-up';
  if (!lead.next_follow_up_at) return lead.status === 'lost' ? 'Lost, no follow-up' : 'No follow-up set';
  const due = new Date(lead.next_follow_up_at);
  const light = leadLight(lead, now);
  if (light === 'red') return `Overdue since ${fmtDay(due)} ${fmtTime(due)}`;
  if (light === 'yellow') return `Today ${fmtTime(due)}`;
  return nyDateKey(due) === addDaysKey(nyDateKey(now), 1) ? `Tomorrow ${fmtTime(due)}` : `${fmtDay(due)} ${fmtTime(due)}`;
}
