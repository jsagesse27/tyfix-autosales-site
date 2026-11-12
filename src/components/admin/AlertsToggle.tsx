'use client';

import { useEffect, useState } from 'react';
import { Bell, BellOff, X } from 'lucide-react';
import { subscribePush, unsubscribePush, sendTestPush } from '@/app/admin/push-actions';

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';
const DISMISS_KEY = 'tyfix-alerts-prompt-dismissed';

type State = 'checking' | 'unsupported' | 'ios-install' | 'no-key' | 'denied' | 'off' | 'on';

function base64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = (s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function currentState(): Promise<State> {
  if (!VAPID) return 'no-key';
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  // iOS only allows web push from an app added to the Home Screen (16.4+).
  if (ios && !standalone) return 'ios-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration('/admin');
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

/**
 * Alerts on or off for this device. `compact` is the one-time prompt on
 * Home: it shows only while alerts are off and can be dismissed.
 */
export default function AlertsToggle({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<State>('checking');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    let live = true;
    currentState().then((s) => live && setState(s));
    try {
      const d = localStorage.getItem(DISMISS_KEY) === '1';
      Promise.resolve().then(() => live && setDismissed(d));
    } catch {
      Promise.resolve().then(() => live && setDismissed(false));
    }
    return () => {
      live = false;
    };
  }, []);

  // Must run straight from the tap: iOS refuses a permission prompt that isn't.
  const turnOn = async () => {
    setBusy(true);
    setNote('');
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off');
        return;
      }
      const reg = await navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' });
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(VAPID) }));
      const r = await subscribePush(sub.toJSON(), navigator.userAgent);
      if (!r.ok) {
        await sub.unsubscribe();
        setNote(r.error ?? 'Not saved.');
        return;
      }
      setState('on');
      setNote('Alerts are on for this device.');
    } catch {
      setNote('Alerts could not be turned on. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    setNote('');
    try {
      const reg = await navigator.serviceWorker.getRegistration('/admin');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await unsubscribePush(sub.endpoint);
        await sub.unsubscribe();
      }
      setState('off');
      setNote('Alerts are off for this device.');
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    const r = await sendTestPush();
    setBusy(false);
    setNote(r.ok ? `Test sent to ${r.sent} of ${r.subscriptions} device${r.subscriptions === 1 ? '' : 's'}.` : r.error ?? 'The test did not reach any device.');
  };

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* private window: the prompt just comes back next time */
    }
  };

  if (compact && (dismissed || !['off', 'ios-install'].includes(state))) return null;

  const message: Record<State, string> = {
    checking: 'Checking this device…',
    unsupported: 'This browser cannot receive alerts.',
    'ios-install': 'Add TyFix Admin to your Home Screen first: tap Share, then Add to Home Screen, and open it from there.',
    'no-key': 'Alerts are not set up on the server yet.',
    denied: 'Notifications are blocked for this site. Allow them in the browser or phone settings, then come back.',
    off: 'Get a push when a lead comes in, again if nobody opens it in 15 minutes, and an hour before each appointment.',
    on: 'This device gets new-lead, 15-minute and appointment alerts.',
  };

  return (
    <section className="admin-card !p-4" aria-label="Alerts">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-lot-line" aria-hidden="true">
          {state === 'on' ? <Bell size={20} /> : <BellOff size={20} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold">Alerts {state === 'on' ? 'on' : 'off'} on this device</p>
          <p className="text-sm text-lot-muted">{message[state]}</p>
          {note && (
            <p className="mt-1 text-sm font-bold" role="status">
              {note}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {state === 'off' && (
              <button type="button" className="btn-admin" disabled={busy} onClick={turnOn}>
                Turn on alerts
              </button>
            )}
            {state === 'on' && (
              <>
                <button type="button" className="btn-admin-outline" disabled={busy} onClick={test}>
                  Send test alert
                </button>
                <button type="button" className="btn-admin-outline" disabled={busy} onClick={turnOff}>
                  Turn off
                </button>
              </>
            )}
          </div>
        </div>
        {compact && (
          <button type="button" onClick={dismiss} aria-label="Dismiss" className="flex h-11 w-11 shrink-0 items-center justify-center text-lot-muted">
            <X size={18} />
          </button>
        )}
      </div>
    </section>
  );
}
