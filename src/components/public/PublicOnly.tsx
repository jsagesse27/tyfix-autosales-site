'use client';

import { usePathname } from 'next/navigation';

/**
 * Renders the public site's extras (splash, chat bot, ad and analytics tags) everywhere but the
 * admin and its login: the splash delayed every admin open by ~3s, the chat button covered the
 * bottom bar, and the tags sent admin URLs (lead ids) to Google and Meta.
 * shortcut: a visitor who navigates client-side from the public site into /login keeps tags
 * already loaded for that tab; fine while admins open /admin or /login directly.
 */
export default function PublicOnly({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? '';
  if (path === '/login' || path === '/admin' || path.startsWith('/admin/')) return null;
  return <>{children}</>;
}
