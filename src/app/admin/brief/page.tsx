import { createClient } from '@/lib/supabase/server';
import Bullet from '@/components/admin/Bullet';
import { usd } from '@/components/admin/home/money';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Brief' };

type Brief = { id: string; kind: 'weekly' | 'monthly'; period: string; facts: Record<string, unknown>; text: string; created_at: string };

/** The facts a brief was built from, as label → value. Money keys get dollars. */
const LABELS: Record<string, string> = {
  sold: 'Sold', profit: 'Profit', missingProfit: 'Sales without a profit figure', prevSold: 'Sold, week before',
  prevProfit: 'Profit, week before', stockCount: 'Cars in stock', stockMoney: 'Money in stock', leadsIn: 'Leads in',
  avgHoursToContact: 'Hours to first contact (avg)', monthToDate: 'Profit this month so far', monthlyBar: 'Monthly bar',
  avgPerCar: 'Profit per car', profitFloor: 'Profit floor',
};
const MONEY = new Set(['profit', 'prevProfit', 'stockMoney', 'monthToDate', 'monthlyBar', 'avgPerCar', 'profitFloor']);

function factRows(f: Record<string, unknown>): [string, string][] {
  const rows: [string, string][] = Object.entries(LABELS)
    .filter(([k]) => k in f)
    .map(([k, label]) => {
      const v = f[k];
      return [label, v === null ? 'not set' : typeof v === 'number' && MONEY.has(k) ? usd(v) : String(v)];
    });
  const best = f.bestSource as { name: string; avgProfit: number; sales: number } | null | undefined;
  if (best) rows.push(['Best source, 90 days', `${best.name}: ${usd(best.avgProfit)} a car, ${best.sales} sales`]);
  const aging = f.aging as { car: string; days: number }[] | undefined;
  if (aging?.length) rows.push(['Oldest on the lot', aging.map((a) => `${a.car} (${a.days}d)`).join(', ')]);
  return rows;
}

export default async function BriefPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.from('briefs').select('*').order('created_at', { ascending: false }).limit(26);
  const briefs = (data ?? []) as Brief[];

  return (
    <div className="mx-auto max-w-[820px] space-y-4">
      <p className="text-sm text-lot-muted">The Monday brief arrives each Monday from 8 am, and the month in review on the 1st. Every number comes from Ty’s sheet and the leads.</p>
      {error && <p className="text-sm font-bold text-light-red">Briefs could not be loaded.</p>}
      {!error && !briefs.length && <p className="admin-card text-sm text-lot-muted">No brief yet. The first one comes next Monday at 8 am.</p>}
      {briefs.map((b) => (
        <article key={b.id} className="admin-card space-y-3 !p-4">
          <h2 className="flex items-center gap-2 text-[15px] font-bold">
            <Bullet letter={b.kind === 'weekly' ? 'W' : 'M'} tone="idle" size={26} />
            {b.kind === 'weekly' ? `Week ${b.period.split('-W')[1]}, ${b.period.slice(0, 4)}` : `Month ${b.period}`}
            <span className="ml-auto text-xs font-normal text-lot-muted">
              {new Date(b.created_at).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' })}
            </span>
          </h2>
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{b.text}</p>
          <details>
            <summary className="cursor-pointer text-sm font-bold text-lot-line">The figures</summary>
            <table className="mt-2 w-full text-sm">
              <tbody className="tabular">
                {factRows(b.facts).map(([label, value]) => (
                  <tr key={label} className="border-t border-lot-hair">
                    <th scope="row" className="py-1.5 pr-3 text-left font-normal text-lot-muted">{label}</th>
                    <td className="py-1.5 text-right font-bold">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </article>
      ))}
    </div>
  );
}
