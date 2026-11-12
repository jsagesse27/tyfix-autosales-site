// Call and Text links for the leads inbox. On phones the buttons open Quo
// (TyFix's company line) with the number filled in; elsewhere they fall back
// to tel: / sms:. Quo documents its deep links for its mobile apps only
// (support.quo.com, deep linking, read 2026-11-08). Pure: `npm run check:quo`.

/** US numbers as E.164 (+1XXXXXXXXXX). Anything else returns null. */
export function toE164(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return null;
}

function quoUrl(path: 'dial' | 'message', params: Record<string, string | null | undefined>): string | null {
  const number = toE164(params.number);
  if (!number) return null;
  const q = new URLSearchParams({ number });
  const from = toE164(params.from);
  if (from) q.set('from', from);
  if (path === 'dial') q.set('action', 'call');
  if (params.text) q.set('text', params.text);
  return `openphone://${path}?${q.toString()}`;
}

export function quoCallUrl(phone: string, from?: string | null): string | null {
  return quoUrl('dial', { number: phone, from });
}

export function quoTextUrl(phone: string, from?: string | null, text?: string): string | null {
  return quoUrl('message', { number: phone, from, text });
}

/** Plain links for desktop, or when a number can't be normalised. */
export function telUrl(phone: string): string {
  return `tel:${toE164(phone) ?? phone.replace(/[^\d+]/g, '')}`;
}

export function smsUrl(phone: string): string {
  return `sms:${toE164(phone) ?? phone.replace(/[^\d+]/g, '')}`;
}
