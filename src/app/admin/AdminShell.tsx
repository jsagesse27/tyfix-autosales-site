'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { LogOut, ExternalLink, RefreshCw } from 'lucide-react';
import { clearAllCaches } from './actions';
import { useSessionLock } from '@/hooks/useSessionLock';
import SessionLockOverlay from '@/components/admin/SessionLockOverlay';
import Bullet from '@/components/admin/Bullet';
import BottomBar from '@/components/admin/BottomBar';
import { NAV_GROUPS, activeItem } from './nav';
import { nyEndOfDay } from '@/lib/ny-time';

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [clearing, setClearing] = useState(false);
  const [timeoutMinutes, setTimeoutMinutes] = useState(4320); // 3 days default
  const [leadsBadge, setLeadsBadge] = useState(0);

  useEffect(() => {
    const fetchSettings = async () => {
      const supabase = createClient();
      const { data } = await supabase.from('site_settings').select('inactivity_timeout_minutes').limit(1).single();
      if (data?.inactivity_timeout_minutes) {
        setTimeoutMinutes(data.inactivity_timeout_minutes);
      }
    };
    fetchSettings();
  }, []);

  // Leads due today or overdue (New York). Re-counted on every page change;
  // a failed count shows no badge rather than a wrong one.
  useEffect(() => {
    let live = true;
    createClient()
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .not('status', 'in', '(lost,closed)')
      .or('lead_type.is.null,lead_type.neq.subscriber')
      .lt('next_follow_up_at', nyEndOfDay(new Date()).toISOString())
      .then(({ count, error }) => {
        if (live) setLeadsBadge(error ? 0 : count ?? 0);
      });
    return () => {
      live = false;
    };
  }, [pathname]);

  const { isLocked, vaultStatus, unlockSession } = useSessionLock({ timeoutMinutes });

  const handleClearCache = async () => {
    setClearing(true);
    try {
      await clearAllCaches();
      alert('Global cache cleared successfully! The live site now shows your latest updates.');
    } catch {
      alert('Failed to clear cache.');
    }
    setClearing(false);
  };

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  const active = activeItem(pathname);

  return (
    <div className="lot min-h-screen lg:flex">
      {/* Desktop rail */}
      <aside className="lot-band sticky top-0 hidden h-screen w-64 shrink-0 flex-col lg:flex">
        <Link href="/admin" className="flex items-center gap-3 border-b border-white/15 px-5 py-5">
          <Bullet letter="T" tone="line" size={34} />
          <span className="leading-tight">
            <span className="block text-[15px] font-bold tracking-tight">TyFix Auto Sales</span>
            <span className="block text-[11px] font-bold uppercase tracking-[0.04em] text-white/60">Admin</span>
          </span>
        </Link>

        <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="mb-1 px-2 text-[11px] font-bold uppercase tracking-[0.04em] text-white/55">{group.title}</p>
              {group.items.map((item) => {
                const on = active?.href === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={on ? 'page' : undefined}
                    className={`flex min-h-10 items-center gap-3 rounded-[6px] px-2 text-sm font-bold transition-colors duration-[240ms] ${
                      on ? 'bg-white/10 text-white' : 'text-white/80 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Bullet letter={item.bullet} tone={on ? 'line' : 'idle'} size={26} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="space-y-1 border-t border-white/15 p-3">
          <Link
            href="/"
            target="_blank"
            className="flex min-h-10 items-center gap-3 rounded-[6px] px-2 text-sm font-bold text-white/70 hover:text-white"
          >
            <ExternalLink size={18} /> View live site
          </Link>
          <button
            onClick={handleLogout}
            className="flex min-h-10 w-full items-center gap-3 rounded-[6px] px-2 text-left text-sm font-bold text-white/70 hover:text-white"
          >
            <LogOut size={18} /> Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top sign band */}
        <header className="lot-band lot-band-top sticky top-0 z-20">
          <div className="flex min-h-14 items-center justify-between gap-3 px-4 pb-3 pt-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Bullet letter={active?.bullet ?? 'T'} tone="line" size={30} />
              <h1 className="truncate text-[26px] font-bold leading-tight tracking-tight lg:text-xl">
                {active?.label ?? 'Admin'}
              </h1>
            </div>
            <button
              onClick={handleClearCache}
              disabled={clearing}
              className="flex min-h-11 items-center gap-2 rounded-[6px] px-2 text-sm font-bold text-white/75 hover:text-white disabled:opacity-50"
              title="Force refresh the public website's data cache globally"
            >
              <RefreshCw size={16} className={clearing ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">{clearing ? 'Purging Cache...' : 'Clear Cache'}</span>
              <span className="sr-only sm:hidden">Clear cache</span>
            </button>
          </div>
        </header>

        {/* Page content. Phone padding clears the bottom bar. The page scrolls, not main:
            overflow-y-auto here made main a second (sideways) scroller that swallowed iPhone swipes. */}
        <main className="min-w-0 flex-1 overflow-x-clip p-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:p-6">
          {children}
        </main>
      </div>

      <BottomBar active={active} leadsBadge={leadsBadge} onLogout={handleLogout} />

      {isLocked && <SessionLockOverlay onUnlock={unlockSession} vaultStatus={vaultStatus} />}
    </div>
  );
}
