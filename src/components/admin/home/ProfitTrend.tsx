'use client';

import { useRef, useState } from 'react';
import { usd } from './money';

const W = 600;
const H = 200;
const PAD = { top: 12, right: 64, bottom: 24, left: 52 };
const LINE = '#8B0000';
const PREV = '#8A8A85';

/** Running profit this period (solid dark red) against the period before (dashed grey). */
export default function ProfitTrend({
  current,
  previous,
  label,
  prevLabel,
  dayLabel,
}: {
  /** Cumulative profit by day, today last. */
  current: number[];
  previous: number[];
  label: string;
  prevLabel: string;
  /** Axis label for day index i, e.g. "Nov 8". */
  dayLabel: (i: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const span = Math.max(current.length, previous.length, 2) - 1;
  const values = [...current, ...previous, 0];
  const lo = Math.min(...values);
  const hiRaw = Math.max(...values);
  const step = niceStep((hiRaw - lo) / 3 || 500);
  const hi = Math.ceil(hiRaw / step) * step || step;
  const floor = Math.floor(lo / step) * step;
  const x = (i: number) => PAD.left + (i / span) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - (v - floor) / (hi - floor)) * (H - PAD.top - PAD.bottom);
  const path = (s: number[]) => s.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const ticks: number[] = [];
  for (let t = floor; t <= hi + 1e-9; t += step) ticks.push(t);

  const pick = (clientX: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return;
    const sx = ((clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(span, Math.round(((sx - PAD.left) / (W - PAD.left - PAD.right)) * span))));
  };

  const last = current.length - 1;
  const tipLeft = hover === null ? 0 : (x(hover) / W) * 100;

  return (
    <figure className="relative">
      <div className="mb-2 flex flex-wrap items-center gap-4 text-xs font-bold text-lot-muted" aria-hidden="true">
        <span className="flex items-center gap-1.5">
          <svg width="22" height="6"><line x1="0" x2="22" y1="3" y2="3" stroke={LINE} strokeWidth="2" /></svg>
          {label}
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="22" height="6"><line x1="0" x2="22" y1="3" y2="3" stroke={PREV} strokeWidth="2" strokeDasharray="4 3" /></svg>
          {prevLabel}
        </span>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full select-none"
        style={{ touchAction: 'pan-y' }}
        role="img"
        aria-label={`Running profit, ${label}: ${usd(current[last] ?? 0)} so far. ${prevLabel}: ${usd(previous[previous.length - 1] ?? 0)}.`}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="#D9D9D4" strokeWidth={t === 0 ? 1.5 : 1} />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="fill-lot-muted text-[11px] tabular-nums">
              {usd(t, true)}
            </text>
          </g>
        ))}
        {[0, Math.round(span / 2), span].map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === span ? 'end' : 'middle'} className="fill-lot-muted text-[11px]">
            {dayLabel(i)}
          </text>
        ))}

        <path d={path(previous)} fill="none" stroke={PREV} strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" />
        {current.length > 1 && (
          <path d={`${path(current)}L${x(last)},${y(Math.max(floor, 0))}L${x(0)},${y(Math.max(floor, 0))}Z`} fill={LINE} opacity={0.08} />
        )}
        <path d={path(current)} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" />

        {/* Direct labels at the ends */}
        {previous.length > 0 && (
          <text x={x(previous.length - 1) + 6} y={y(previous[previous.length - 1]) + 4} className="fill-lot-muted text-[11px] font-bold tabular-nums">
            {usd(previous[previous.length - 1], true)}
          </text>
        )}
        {current.length > 0 && (
          <>
            <circle cx={x(last)} cy={y(current[last])} r={4} fill={LINE} stroke="#fff" strokeWidth={2} />
            <text x={x(last) + 8} y={y(current[last]) - 6} className="fill-lot-ink text-[12px] font-bold tabular-nums">
              {usd(current[last], true)}
            </text>
          </>
        )}

        {hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="#111" strokeWidth={1} />
            {hover < previous.length && <circle cx={x(hover)} cy={y(previous[hover])} r={4} fill={PREV} stroke="#fff" strokeWidth={2} />}
            {hover < current.length && <circle cx={x(hover)} cy={y(current[hover])} r={4} fill={LINE} stroke="#fff" strokeWidth={2} />}
          </g>
        )}
      </svg>

      {hover !== null && (
        <div
          className="pointer-events-none absolute top-6 z-10 rounded-[6px] bg-lot-band px-3 py-2 text-xs text-white shadow-[0_6px_16px_rgba(0,0,0,0.25)]"
          style={{ left: `clamp(0px, calc(${tipLeft}% - 80px), calc(100% - 170px))`, width: 170 }}
          role="status"
        >
          <p className="font-bold">{dayLabel(hover)}</p>
          <p className="flex items-center justify-between gap-2 tabular-nums">
            <span className="flex items-center gap-1.5">
              <svg width="14" height="4"><line x1="0" x2="14" y1="2" y2="2" stroke="#fff" strokeWidth="2" /></svg>
              {label}
            </span>
            {hover < current.length ? usd(current[hover]) : '–'}
          </p>
          <p className="flex items-center justify-between gap-2 text-white/75 tabular-nums">
            <span className="flex items-center gap-1.5">
              <svg width="14" height="4"><line x1="0" x2="14" y1="2" y2="2" stroke="#fff" strokeWidth="2" strokeDasharray="3 2" /></svg>
              {prevLabel}
            </span>
            {hover < previous.length ? usd(previous[hover]) : '–'}
          </p>
        </div>
      )}

      {/* sr-only on the div: a <table> ignores the 1px height and stretches the page. */}
      <div className="sr-only">
        <table>
          <caption>Running profit by day</caption>
          <thead>
            <tr><th>Day</th><th>{label}</th><th>{prevLabel}</th></tr>
          </thead>
          <tbody>
            {Array.from({ length: span + 1 }, (_, i) => (
              <tr key={i}>
                <td>{dayLabel(i)}</td>
                <td>{i < current.length ? usd(current[i]) : ''}</td>
                <td>{i < previous.length ? usd(previous[i]) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(Math.abs(raw)));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}
