const whole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/** $1,234 (or $1.2k when short, for chart axes and end labels). */
export function usd(v: number, short = false): string {
  if (short && Math.abs(v) >= 1000) return `${v < 0 ? '−' : ''}$${(Math.abs(v) / 1000).toFixed(Math.abs(v) >= 10_000 ? 0 : 1)}k`;
  return whole.format(v).replace('-', '−');
}
