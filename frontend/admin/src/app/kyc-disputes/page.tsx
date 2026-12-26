'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';

interface Dispute {
  _id: string;
  claimant_user_id: string;
  status: string;
  created_at: string;
}

export default function KycDisputesPage() {
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [msg, setMsg] = useState('');

  async function load() {
    try {
      const res = await adminFetch<{ disputes: Dispute[] }>('/admin/kyc/disputes');
      setDisputes(res.disputes);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  useEffect(() => { void load(); }, []);

  async function resolve(id: string, decision: 'RESOLVED_TRUE_OWNER' | 'REJECTED') {
    try {
      await adminFetch(`/admin/kyc/disputes/${id}/resolve`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({ decision }),
      });
      await load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold text-brand-950">NID Disputes</h1>
      {msg && <p className="text-sm text-danger-500">{msg}</p>}
      <div className="space-y-2">
        {disputes.length === 0 ? (
          <p className="text-sm text-ink-500">No open NID disputes.</p>
        ) : (
          disputes.map((d) => (
            <div key={d._id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <div>
                <p className="font-bold">{d._id}</p>
                <p className="text-xs text-ink-500">{d.status} • {new Date(d.created_at).toLocaleString()}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => resolve(d._id, 'RESOLVED_TRUE_OWNER')} className="rounded-full bg-success-600 px-3 py-1 text-xs font-bold text-white">Resolve True Owner</button>
                <button onClick={() => resolve(d._id, 'REJECTED')} className="rounded-full bg-danger-500 px-3 py-1 text-xs font-bold text-white">Reject</button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
