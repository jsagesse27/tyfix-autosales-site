import type { VehicleLabel } from '@/lib/types';

const STYLE: Record<VehicleLabel, string> = {
  'Price Reduced': 'badge-sold',
  'Best Deal': 'badge-active',
  'Just Arrived': 'badge-new',
  'Low Miles': 'badge-hidden',
  'Featured': 'badge-featured',
};

/** The labels a car earned (src/lib/vehicle-labels.ts), as bare badges for the caller's flex row. */
export default function VehicleLabels({ labels }: { labels?: VehicleLabel[] }) {
  return <>{labels?.map((l) => <span key={l} className={`badge ${STYLE[l]} text-[10px]`}>{l}</span>)}</>;
}
