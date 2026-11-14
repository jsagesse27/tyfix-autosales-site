'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUp } from 'lucide-react';
import Bullet from '@/components/admin/Bullet';

/** Home's question box: it opens Ask with the question already asked. Always on, not a widget. */
export default function AskCard() {
  const [q, setQ] = useState('');
  const router = useRouter();
  return (
    <form
      className="admin-card flex items-center gap-2 !p-2"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(q.trim() ? `/admin/ask?q=${encodeURIComponent(q.trim().slice(0, 500))}` : '/admin/ask');
      }}
    >
      <Bullet letter="?" tone="line" size={30} className="ml-1" />
      <label htmlFor="home-ask" className="sr-only">Ask about cars or leads</label>
      <input
        id="home-ask"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Ask: most profitable month for Honda?"
        maxLength={500}
        className="input-field min-h-11 flex-1 !border-0"
        autoComplete="off"
      />
      <button type="submit" className="btn-admin !px-3" aria-label="Ask">
        <ArrowUp size={18} />
      </button>
    </form>
  );
}
