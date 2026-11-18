'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { saveBusinessSettings } from '@/app/admin/home-actions';

/** Monthly bar and profit floor: one shared row, saved at once (not part of Save All). */
export default function BusinessSettings() {
  const [bar, setBar] = useState('');
  const [floor, setFloor] = useState('');
  const [state, setState] = useState<'loading' | 'idle' | 'saving' | 'saved' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    createClient()
      .from('business_settings')
      .select('monthly_bar, profit_floor')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          setState('error');
          setMessage('Could not load. Has the Phase 3 migration been applied?');
          return;
        }
        setBar(data?.monthly_bar?.toString() ?? '');
        setFloor(data?.profit_floor?.toString() ?? '');
        setState('idle');
      });
  }, []);

  const save = async () => {
    setState('saving');
    const r = await saveBusinessSettings(bar.trim(), floor.trim());
    setState(r.ok ? 'saved' : 'error');
    setMessage(r.ok ? 'Saved.' : (r.error ?? 'Not saved.'));
  };

  const field = (id: string, label: string, hint: string, value: string, set: (v: string) => void) => (
    <div>
      <label htmlFor={id} className="lot-label block">{label}</label>
      <div className="relative mt-1">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lot-muted">$</span>
        <input
          id={id}
          inputMode="numeric"
          value={value}
          onChange={(e) => set(e.target.value.replace(/[^\d]/g, ''))}
          disabled={state === 'loading'}
          placeholder="Not set"
          className="input-field min-h-11 !pl-7"
        />
      </div>
      <p className="mt-1 text-xs text-lot-muted">{hint}</p>
    </div>
  );

  return (
    <section className="admin-card space-y-4" aria-labelledby="business-settings">
      <div>
        <h2 id="business-settings" className="text-lg font-bold">Business numbers</h2>
        <p className="text-sm text-lot-muted">The Monday brief and alerts measure against these. Empty means not set.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {field('monthly-bar', 'Monthly bar', 'Rent plus payroll: the profit a month has to clear.', bar, setBar)}
        {field('profit-floor', 'Profit floor per car', 'Asking price minus cost below this gets an alert.', floor, setFloor)}
      </div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={save} disabled={state === 'loading' || state === 'saving'} className="btn-admin">
          {state === 'saving' ? 'Saving…' : 'Save'}
        </button>
        {message && (
          <p className={`text-sm font-bold ${state === 'error' ? 'text-light-red' : 'text-lot-muted'}`} role="status">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
