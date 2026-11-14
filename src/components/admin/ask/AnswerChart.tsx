'use client';

import { useState } from 'react';
import { usd } from '@/components/admin/home/money';
import { formatCell, type Cell } from './AnswerTable';

const LINE = '#8B0000'; // TyFix dark red, the same mark colour as the profit trend
const W = 600;

/**
 * One measure across 3 to 24 groups: horizontal bars for categories, a line
 * for months. Single series, so no legend: the column header names it. The
 * table under it is the accessible view, so the chart is labelled, not repeated.
 */
export default function AnswerChart({ kind, columns, rows }: { kind: 'bar' | 'line'; columns: string[]; rows: Cell[][] }) {
  const [hover, setHover] = useState<number | null>(null);
  const measure = columns[1];
  const points = rows.map((r) => ({ label: formatCell(columns[0], r[0]), v: typeof r[1] === 'number' ? r[1] : 0 }));
  const money = /profit|price|total into car/.test(measure);
  const fmt = (v: number) => (money ? usd(v, true) : String(Math.round(v * 10) / 10));
  const lo = Math.min(0, ...points.map((p) => p.v));
  const hi = Math.max(0, ...points.map((p) => p.v)) || 1;
  const tip = hover === null ? null : (
    <p className="pointer-events-none mt-1 text-xs font-bold tabular-nums" role="status">
      {points[hover].label}: {formatCell(measure, rows[hover][1])}
    </p>
  );

  if (kind === 'line') {
    const sorted = points.map((p, i) => ({ ...p, i })).sort((a, b) => a.label.localeCompare(b.label));
    const H = 180;
    const PAD = { top: 16, right: 16, bottom: 24, left: 52 };
    const x = (i: number) => PAD.left + (i / Math.max(sorted.length - 1, 1)) * (W - PAD.left - PAD.right);
    const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom);
    const d = sorted.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
    return (
      <figure>
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${measure} by ${columns[0]}, ${sorted.length} months. Figures in the table below.`}>
          {[lo, hi].concat(lo < 0 ? [0] : []).map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="#D9D9D4" strokeWidth={t === 0 ? 1.5 : 1} />
              <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="fill-lot-muted text-[11px] tabular-nums">{fmt(t)}</text>
            </g>
          ))}
          {[0, sorted.length - 1].map((i) => (
            <text key={i} x={x(i)} y={H - 6} textAnchor={i ? 'end' : 'start'} className="fill-lot-muted text-[11px]">{sorted[i].label}</text>
          ))}
          <path d={d} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" />
          {sorted.map((p, i) => (
            <g key={p.label} onPointerEnter={() => setHover(p.i)} onPointerDown={() => setHover(p.i)} onPointerLeave={() => setHover(null)}>
              {/* Hit target wider than the mark. */}
              <rect x={x(i) - 12} y={PAD.top} width={24} height={H - PAD.top - PAD.bottom} fill="transparent" />
              <circle cx={x(i)} cy={y(p.v)} r={hover === p.i ? 5 : 4} fill={LINE} stroke="#fff" strokeWidth={2} />
            </g>
          ))}
        </svg>
        {tip}
      </figure>
    );
  }

  const ROW = 28;
  const LABEL_W = 150;
  const VALUE_W = 64;
  const H = points.length * ROW;
  const span = W - LABEL_W - VALUE_W;
  const x = (v: number) => LABEL_W + ((v - lo) / (hi - lo)) * span;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${measure} by ${columns[0]}, ${points.length} groups. Figures in the table below.`}>
        <line x1={x(0)} x2={x(0)} y1={0} y2={H} stroke="#D9D9D4" strokeWidth={1.5} />
        {points.map((p, i) => {
          const x0 = Math.min(x(0), x(p.v));
          const w = Math.max(Math.abs(x(p.v) - x(0)), 2);
          return (
            <g key={i} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} onPointerLeave={() => setHover(null)}>
              <rect x={0} y={i * ROW} width={W} height={ROW} fill={hover === i ? '#F2F2EF' : 'transparent'} />
              <text x={LABEL_W - 8} y={i * ROW + 18} textAnchor="end" className="fill-lot-ink text-[12px] font-bold">
                {p.label.length > 20 ? `${p.label.slice(0, 19)}…` : p.label}
              </text>
              <rect x={x0} y={i * ROW + 7} width={w} height={ROW - 14} rx={4} fill={LINE} />
              <text x={W - VALUE_W + 6} y={i * ROW + 18} className="fill-lot-muted text-[12px] tabular-nums">{fmt(p.v)}</text>
            </g>
          );
        })}
      </svg>
      {tip}
    </figure>
  );
}
