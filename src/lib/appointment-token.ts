import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Appointment cancel/reschedule link tokens.
 *
 * These prove that whoever holds the link is the person who booked, so the
 * secret behind them has to actually be secret — it lives in the environment,
 * never in source. Rotating APPOINTMENT_TOKEN_SECRET invalidates every
 * outstanding link, which is acceptable: bookings cap at 7 days out.
 */

function getSecret(): string {
  const secret = process.env.APPOINTMENT_TOKEN_SECRET;
  if (!secret) {
    throw new Error('Missing APPOINTMENT_TOKEN_SECRET');
  }
  return secret;
}

export function generateAppointmentToken(id: string, createdAt: string): string {
  return createHmac('sha256', getSecret())
    .update(`${id}:${createdAt}`)
    .digest('hex')
    .slice(0, 32);
}

/** Constant-time comparison so a token can't be recovered by timing the response. */
export function verifyAppointmentToken(
  id: string,
  createdAt: string,
  token: string | null | undefined
): boolean {
  if (!token) return false;

  const expected = generateAppointmentToken(id, createdAt);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(token, 'utf8');

  // timingSafeEqual throws on length mismatch, so check that first.
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
