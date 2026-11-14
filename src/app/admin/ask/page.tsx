import AskPanel from '@/components/admin/ask/AskPanel';

export const metadata = { title: 'Ask' };

export default async function AskPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return <AskPanel initialQuestion={typeof q === 'string' ? q : undefined} />;
}
