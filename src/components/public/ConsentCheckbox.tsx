'use client';

import { CONSENT_TEXT } from '@/lib/consent';

// One checkbox for every public form that collects a phone number. The text
// comes from lib/consent.ts; the policy links sit outside it so the disclosure
// string stays exactly what the terms page and the carrier registration say.
export default function ConsentCheckbox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="pt-1">
      <label className="flex items-start gap-2 cursor-pointer">
        <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="mt-1 accent-primary w-4 h-4 flex-shrink-0" />
        <span className="text-[11px] text-slate-500 leading-tight">{CONSENT_TEXT}</span>
      </label>
      <p className="text-[11px] text-slate-400 leading-tight mt-1 pl-6">
        See our <a href="/privacy" target="_blank" rel="noopener" className="underline">Privacy Policy</a> and{' '}
        <a href="/terms" target="_blank" rel="noopener" className="underline">Terms</a>.
      </p>
    </div>
  );
}
