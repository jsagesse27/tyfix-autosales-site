import type { Metadata, Viewport } from 'next';
import AdminShell from './AdminShell';

// Linked only here, so the public site never offers to install "TyFix Admin".
export const metadata: Metadata = {
  // absolute: skip the public "%s | TyFix Auto Sales" template; tabs and the app switcher say Admin.
  title: { absolute: 'TyFix Admin' },
  manifest: '/admin.webmanifest',
  appleWebApp: { capable: true, title: 'TyFix Admin', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
};

export const viewport: Viewport = { themeColor: '#111111' };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
