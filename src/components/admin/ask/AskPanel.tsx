'use client';

import { useEffect, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import { ArrowUp } from 'lucide-react';
import AnswerTable, { type Cell } from './AnswerTable';
import AnswerChart from './AnswerChart';

export const SUGGESTED = [
  'Most sold car this year',
  'Most profitable month for Honda',
  'What should we buy next?',
  'Cars over 30 days',
  'How fast do we call new leads?',
];

type LookupOutput =
  | { error: string }
  | { columns: string[]; rows: Cell[][]; note: string; chart: { kind: 'bar' | 'line' } | null; dataSource: string; readAt: string | null };

function Figures({ out }: { out: LookupOutput }) {
  if ('error' in out) return <p className="text-xs text-lot-muted">Lookup refused: {out.error}</p>;
  return (
    <div className="space-y-2">
      {out.chart && <AnswerChart kind={out.chart.kind} columns={out.columns} rows={out.rows} />}
      <AnswerTable columns={out.columns} rows={out.rows} />
      <p className="text-[11px] text-lot-muted">
        {[
          out.note,
          out.dataSource === 'snapshot' && out.readAt
            ? `Sheet unreachable: last good copy, ${new Date(out.readAt).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`
            : out.dataSource === 'sheet'
              ? 'From Ty’s sheet.'
              : 'From the leads in the admin.',
        ]
          .filter(Boolean)
          .join(' ')}
      </p>
    </div>
  );
}

/** Ask: a question box over Ty's sheet and the leads. Nothing is stored; a reload starts over. */
export default function AskPanel({ initialQuestion }: { initialQuestion?: string }) {
  const [input, setInput] = useState('');
  const { messages, sendMessage, status, error } = useChat({ transport: new DefaultChatTransport({ api: '/api/ask' }) });
  const busy = status === 'submitted' || status === 'streaming';
  const asked = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  const ask = (text: string) => {
    const q = text.trim().slice(0, 500);
    if (!q || busy) return;
    sendMessage({ text: q });
    setInput('');
  };

  // A question typed on Home arrives as ?q=; ask it once.
  useEffect(() => {
    if (initialQuestion && !asked.current) {
      asked.current = true;
      sendMessage({ text: initialQuestion.slice(0, 500) });
    }
  }, [initialQuestion, sendMessage]);

  // Braces on purpose: Chrome's scrollIntoView now returns a Promise, and React calls an effect's return value as its cleanup.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [messages.length, status]);

  return (
    <div className="mx-auto max-w-[820px] space-y-4">
      {messages.length === 0 && (
        <section className="admin-card !p-4">
          <p className="mb-3 text-sm text-lot-muted">Ask about the cars on Ty’s sheet or the leads. Every answer shows the figures it came from.</p>
          <ul className="flex flex-wrap gap-2">
            {SUGGESTED.map((s) => (
              <li key={s}>
                <button type="button" onClick={() => ask(s)} className="btn-admin-outline !px-3 text-sm">
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ol className="space-y-4" aria-live="polite">
        {messages.map((m) => (
          <li key={m.id} className={m.role === 'user' ? 'flex justify-end' : ''}>
            {m.role === 'user' ? (
              <p className="max-w-[85%] rounded-[6px] bg-lot-ink px-3 py-2 text-sm text-white">
                {m.parts.map((p) => (p.type === 'text' ? p.text : '')).join('')}
              </p>
            ) : (
              <div className="admin-card space-y-3 !p-4">
                {m.parts.map((p, i) => {
                  if (p.type === 'text') return p.text ? <p key={i} className="whitespace-pre-wrap text-[15px] leading-relaxed">{p.text}</p> : null;
                  if (p.type === 'tool-ask_lookup') {
                    if (p.state === 'output-available') return <Figures key={i} out={p.output as LookupOutput} />;
                    if (p.state === 'output-error') return <p key={i} className="text-xs text-light-red">The lookup failed. Try asking again.</p>;
                    return <p key={i} className="text-xs text-lot-muted">Looking it up…</p>;
                  }
                  return null;
                })}
              </div>
            )}
          </li>
        ))}
      </ol>

      {busy && messages[messages.length - 1]?.role === 'user' && <p className="text-sm text-lot-muted" role="status">Thinking…</p>}
      {error && <p className="text-sm font-bold text-light-red" role="alert">Ask didn’t answer. {/429/.test(error.message) ? 'Too many questions; wait a few minutes.' : 'Try again in a minute.'}</p>}
      <div ref={end} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="sticky bottom-[calc(72px+env(safe-area-inset-bottom))] flex gap-2 rounded-[6px] border border-lot-hair bg-white p-2 shadow-[0_6px_16px_rgba(0,0,0,0.12)] lg:bottom-4"
      >
        <label htmlFor="ask-input" className="sr-only">Your question</label>
        <input
          id="ask-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about cars or leads"
          maxLength={500}
          className="input-field min-h-11 flex-1 !border-0"
          autoComplete="off"
        />
        <button type="submit" disabled={busy || !input.trim()} className="btn-admin !px-3" aria-label="Ask">
          <ArrowUp size={18} />
        </button>
      </form>
    </div>
  );
}
