// Lead pipeline rules (Phase 2, decided 2026-10-02 and 2026-11-08). Pure, so
// the self-check runs under bare node: `npm run check:lead-rules`.
import { nyDateKey } from './ny-time.ts';

export const LEAD_STATUSES = ['new', 'contacted', 'appointment', 'showed', 'sold', 'lost'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

/** Every lead from before Phase 2. Allowed by the database, set by no button. */
export const LEGACY_STATUS = 'closed';
export type AnyLeadStatus = LeadStatus | typeof LEGACY_STATUS;

export const STATUS_LABELS: Record<AnyLeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  appointment: 'Appointment',
  showed: 'Showed',
  sold: 'Sold',
  lost: 'Lost',
  closed: 'Handled · before new system',
};

export function isLeadStatus(v: unknown): v is LeadStatus {
  return typeof v === 'string' && (LEAD_STATUSES as readonly string[]).includes(v);
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * The next follow-up a status change sets.
 * new +1h · contacted +3d · appointment the day after it (+1d if no time known)
 * · showed +2d · sold +7d · lost none.
 */
export function nextFollowUp(
  status: LeadStatus,
  { now, appointmentAt }: { now: Date; appointmentAt?: Date | null },
): Date | null {
  const t = now.getTime();
  switch (status) {
    case 'new':
      return new Date(t + HOUR);
    case 'contacted':
      return new Date(t + 3 * DAY);
    case 'appointment':
      return new Date((appointmentAt ? appointmentAt.getTime() : t) + DAY);
    case 'showed':
      return new Date(t + 2 * DAY);
    case 'sold':
      return new Date(t + 7 * DAY);
    case 'lost':
      return null;
  }
}

/** Newsletter sign-ups live in `leads` but are not sales leads: no light, no due count, no push. */
export const SUBSCRIBER_TYPE = 'subscriber';

export type Light = 'green' | 'yellow' | 'red';

/**
 * Auction light for a lead: red overdue, yellow due later today (New York),
 * green handled (future follow-up or none). Old `closed` leads and newsletter
 * sign-ups get no light.
 */
export function leadLight(
  lead: { status: string; next_follow_up_at?: string | null; lead_type?: string | null },
  now: Date,
): Light | null {
  if (lead.status === LEGACY_STATUS || lead.lead_type === SUBSCRIBER_TYPE) return null;
  if (!lead.next_follow_up_at) return 'green';
  const due = new Date(lead.next_follow_up_at);
  if (due.getTime() <= now.getTime()) return 'red';
  return nyDateKey(due) === nyDateKey(now) ? 'yellow' : 'green';
}
