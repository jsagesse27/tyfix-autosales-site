import { getCachedSettings } from '@/lib/cache';
import LeadsInbox from '@/components/admin/leads/LeadsInbox';

// The company line Quo calls and texts from is the number on the website.
export default async function AdminLeadsPage({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const [{ lead }, settings] = await Promise.all([searchParams, getCachedSettings().catch(() => null)]);
  return <LeadsInbox fromNumber={settings?.phone_number || null} initialLeadId={typeof lead === 'string' ? lead : null} />;
}
