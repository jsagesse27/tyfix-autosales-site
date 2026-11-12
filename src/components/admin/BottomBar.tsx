'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ExternalLink, LogOut } from 'lucide-react';
import Bullet from './Bullet';
import { NAV_GROUPS, type NavItem } from '@/app/admin/nav';

const MAIN = ['/admin', '/admin/leads', '/admin/inventory/new', '/admin/inventory'];

/** Phone-only black band: Home, Leads, Buy, Cars, More. */
export default function BottomBar({
  active,
  leadsBadge,
  onLogout,
}: {
  active?: NavItem;
  leadsBadge: number;
  onLogout: () => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const activeHref = active?.href;

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMoreOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const moreActive = !!activeHref && !MAIN.includes(activeHref);

  const tab = (href: string, label: string, letter: string, badge = 0) => {
    const on = activeHref === href;
    return (
      <Link
        key={href}
        href={href}
        aria-current={on ? 'page' : undefined}
        className="relative flex min-h-[60px] flex-col items-center justify-center gap-1"
      >
        <span className="relative">
          <Bullet letter={letter} tone={on ? 'line' : 'idle'} size={30} />
          {badge > 0 && (
            <span className="absolute -right-2 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-light-red px-1 text-[11px] font-bold text-white tabular-nums">
              {badge > 99 ? '99+' : badge}
              <span className="sr-only"> leads due or overdue</span>
            </span>
          )}
        </span>
        <span className="text-[11px] font-bold">{label}</span>
      </Link>
    );
  };

  return (
    <>
      <nav
        aria-label="Main"
        className="lot-band lot-band-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 pb-[calc(8px+env(safe-area-inset-bottom))] lg:hidden"
      >
        {tab('/admin', 'Home', 'H')}
        {tab('/admin/leads', 'Leads', 'L', leadsBadge)}
        <Link
          href="/admin/inventory/new"
          aria-current={activeHref === '/admin/inventory/new' ? 'page' : undefined}
          className="flex min-h-[60px] flex-col items-center justify-center gap-1"
        >
          <Bullet letter="+" tone="white" size={36} className="text-2xl" />
          <span className="text-[11px] font-bold">Buy</span>
        </Link>
        {tab('/admin/inventory', 'Cars', 'C')}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          className="flex min-h-[60px] flex-col items-center justify-center gap-1"
        >
          <Bullet letter="M" tone={moreActive ? 'line' : 'idle'} size={30} />
          <span className="text-[11px] font-bold">More</span>
        </button>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="More">
          <button
            type="button"
            aria-label="Close"
            className="absolute inset-0 bg-black/40"
            onClick={() => setMoreOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-[6px] bg-white pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.25)]">
            {NAV_GROUPS.map((g) => (
              <div key={g.title} className="border-b border-lot-hair px-4 py-3">
                <p className="lot-label mb-1">{g.title}</p>
                {g.items.map((i) => (
                  <Link
                    key={i.href}
                    href={i.href}
                    aria-current={activeHref === i.href ? 'page' : undefined}
                    onClick={() => setMoreOpen(false)}
                    className="flex min-h-11 items-center gap-3 text-[15px] font-bold"
                  >
                    <Bullet letter={i.bullet} tone={activeHref === i.href ? 'line' : 'idle'} size={26} />
                    {i.label}
                  </Link>
                ))}
              </div>
            ))}
            <div className="px-4 py-3">
              <Link href="/" target="_blank" className="flex min-h-11 items-center gap-3 text-[15px] font-bold text-lot-muted">
                <ExternalLink size={18} /> View live site
              </Link>
              <button
                type="button"
                onClick={onLogout}
                className="flex min-h-11 w-full items-center gap-3 text-left text-[15px] font-bold text-light-red"
              >
                <LogOut size={18} /> Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
