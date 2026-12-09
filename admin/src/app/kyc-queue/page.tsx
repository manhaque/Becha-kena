'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';

interface KycItem {
  _id: string;
  submission_type: string;
  status: string;
  nid_last4: string | null;
}

export default function KycQueuePage() {
  const [queue, setQueue] = useState<KycItem[]>([]);
  const [statusMsg, setStatusMsg] = useState('');

  async function loadQueue() {
    try {
      const res = await adminFetch<{ queue: KycItem[] }>('/admin/kyc/queue');
      setQueue(res.queue);
    } catch (err) {
      setStatusMsg((err as Error).message);
    }
  }

  useEffect(() => {
    void loadQueue();
  }, []);

  async function decide(id: string, decision: 'APPROVE' | 'REJECT') {
    try {
      await adminFetch(`/admin/kyc/${id}/claim`, { method: 'POST' });
      await adminFetch(`/admin/kyc/${id}/decision`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({ decision, reject_reason: decision === 'REJECT' ? 'MANUAL_REJECT' : undefined }),
      });
      await loadQueue();
    } catch (err) {
      setStatusMsg((err as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Manual KYC Review Queue</h1>
      {statusMsg && <p className="text-sm text-red-600">{statusMsg}</p>}
      <div className="space-y-2">
        {queue.map((item) => (
          <div key={item._id} className="rounded bg-white p-4 shadow-sm flex justify-between items-center">
            <div>
              <div className="font-semibold">{item.submission_type} • NID ****{item.nid_last4 ?? '????'}</div>
              <div className="text-xs text-slate-500">{item.status}</div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => decide(item._id, 'APPROVE')} className="rounded bg-emerald-600 px-3 py-1 text-xs text-white">Approve</button>
              <button onClick={() => decide(item._id, 'REJECT')} className="rounded bg-red-600 px-3 py-1 text-xs text-white">Reject</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
