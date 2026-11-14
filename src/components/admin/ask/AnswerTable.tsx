import { displayMake } from '@/lib/canon';
import { usd } from '@/components/admin/home/money';

export type Cell = string | number | null;

const MONEY = /profit|price|total into car/;

/** A cell for the screen: dollars where the column is money, capitals on makes. */
export function formatCell(column: string, v: Cell): string {
  if (v === null) return '–';
  if (typeof v === 'number') return MONEY.test(column) ? usd(v) : String(Math.round(v * 10) / 10);
  return column === 'make' ? displayMake(v) : v.replace(/_/g, ' ');
}

/** The figures behind an answer. Always shown, so every number the AI states can be checked. */
export default function AnswerTable({ columns, rows }: { columns: string[]; rows: Cell[][] }) {
  if (!rows.length) return <p className="text-sm text-lot-muted">No records match.</p>;
  return (
    <div className="max-h-80 overflow-auto rounded-[6px] border border-lot-hair bg-white">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-white">
          <tr className="lot-label text-left">
            {columns.map((c, i) => (
              <th key={c} scope="col" className={`whitespace-nowrap px-3 py-2 font-bold ${i && typeof rows[0][i] === 'number' ? 'text-right' : ''}`}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular">
          {rows.map((r, ri) => (
            <tr key={ri} className="border-t border-lot-hair">
              {r.map((v, i) => (
                <td key={i} className={`whitespace-nowrap px-3 py-2 ${typeof v === 'number' ? 'text-right' : i === 0 ? 'font-bold' : ''}`}>
                  {formatCell(columns[i], v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
