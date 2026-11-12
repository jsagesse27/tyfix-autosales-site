'use client';

import { useSyncExternalStore } from 'react';
import { Phone, MessageSquare } from 'lucide-react';
import { quoCallUrl, quoTextUrl, telUrl, smsUrl } from '@/lib/quo';

const QUERY = '(pointer: coarse)';
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(QUERY);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};

/** True on touch phones, where Call and Text open Quo instead of tel: / sms:. */
export function useCoarsePointer() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}

/**
 * Call and Text for one lead. Each tap logs a `call` or `text` through
 * `onContact`; the link opens whether or not the log saves.
 */
export default function ContactButtons({
  phone,
  fromNumber,
  onContact,
  size = 'sm',
}: {
  phone: string;
  fromNumber: string | null;
  onContact: (kind: 'call' | 'text') => void;
  size?: 'sm' | 'lg';
}) {
  const coarse = useCoarsePointer();
  if (!phone) return null;
  const call = (coarse && quoCallUrl(phone, fromNumber)) || telUrl(phone);
  const text = (coarse && quoTextUrl(phone, fromNumber)) || smsUrl(phone);

  if (size === 'lg') {
    return (
      <div className="grid grid-cols-2 gap-2">
        <a href={call} onClick={() => onContact('call')} className="btn-admin">
          <Phone size={18} /> Call
        </a>
        <a href={text} onClick={() => onContact('text')} className="btn-admin-outline">
          <MessageSquare size={18} /> Text
        </a>
      </div>
    );
  }

  const cls =
    'flex h-11 w-11 items-center justify-center rounded-[6px] border border-lot-hair bg-white text-lot-ink hover:border-lot-ink';
  return (
    <div className="flex shrink-0 gap-1.5">
      <a href={call} onClick={() => onContact('call')} className={cls} aria-label={`Call ${phone}`}>
        <Phone size={18} />
      </a>
      <a href={text} onClick={() => onContact('text')} className={cls} aria-label={`Text ${phone}`}>
        <MessageSquare size={18} />
      </a>
    </div>
  );
}
