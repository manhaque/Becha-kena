'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';

interface Thread {
  _id: string;
  effectiveStatus: string;
  listing_snapshot: { title: string; price_bdt: number };
}

export default function ChatsPage() {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ threads: Thread[] }>('/chats')
      .then((res) => setThreads(res.threads))
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">My Chats</h1>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="space-y-2">
        {threads.map((t) => (
          <div key={t._id} className="rounded border bg-white p-4 flex justify-between items-center">
            <div>
              <div className="font-semibold">{t.listing_snapshot.title}</div>
              <div className="text-xs text-slate-500">৳{t.listing_snapshot.price_bdt.toLocaleString()}</div>
            </div>
            <span className="rounded bg-slate-100 px-2 py-1 text-xs font-medium">{t.effectiveStatus}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
