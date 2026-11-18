import { displayMake } from '@/lib/canon';
import type { CarFacts } from '@/lib/ledger-rules';

/** A sheet car as the browser sees it: Sold To (buyer names, phones) stays on the server. */
export type HomeCar = CarFacts;
export type HomeLead = {
  id: string;
  name: string;
  status: string;
  lead_type: string | null;
  next_follow_up_at: string | null;
  created_at: string;
  vehicle_of_interest: string | null;
};
export type HomeAppointment = { id: string; name: string; preferred_time: string; vehicle_interest: string | null };
export type HomeVehicle = {
  id: string;
  stock_number: string | null;
  year: number | null;
  make: string | null;
  model: string | null;
  listing_status: string;
  price: number | null;
  photos: unknown[] | null;
};

export type Band = 'green' | 'yellow' | 'red';

/** Days-on-lot bands for the Lot Line (Suave, 2026-11-12): 0–20, 21–30, 31+. */
export function band(days: number): Band {
  return days <= 20 ? 'green' : days <= 30 ? 'yellow' : 'red';
}

export const ZONES: { band: Band; label: string; dot: string }[] = [
  { band: 'green', label: '0–20 days', dot: 'bg-light-green' },
  { band: 'yellow', label: '21–30 days · push it', dot: 'bg-light-yellow' },
  { band: 'red', label: '31+ days · cut it', dot: 'bg-light-red' },
];

export const carName = (c: { year: string | number | null; make: string | null; model: string | null }) =>
  [c.year, c.make && displayMake(c.make), c.model].filter(Boolean).join(' ');
