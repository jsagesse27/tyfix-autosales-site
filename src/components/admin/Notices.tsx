/** Status lines after a save. The dot carries the tone; green is never text (it fails AA on white). */
export type Notice = { tone: 'ok' | 'warn' | 'fail'; text: string };

const DOT = { ok: 'bg-light-green', warn: 'bg-light-yellow', fail: 'bg-light-red' } as const;

export default function Notices({ lines, className = '' }: { lines: Notice[]; className?: string }) {
  if (!lines.length) return null;
  return (
    // Role on a wrapper so the <ul> keeps its list meaning for screen readers.
    <div role={lines.some((l) => l.tone === 'fail') ? 'alert' : 'status'} className={className}>
      <ul className="space-y-1 text-sm text-lot-ink">
        {lines.map((l, i) => (
          <li key={i} className="flex items-start gap-2">
            <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[l.tone]}`} />
            <span>{l.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
