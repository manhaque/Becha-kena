'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';

interface Appeal {
  _id: string;
  enforcement_type: string;
  statement: string;
  status: string;
}

export default function AdminAppealsPage() {
  const [appeals, setAppeals] = useState<Appeal[]>([]);
  const [msg, setMsg] = useState('');

  async function load() {
    try {
      const res = await adminFetch<{ appeals: Appeal[] }>('/admin/appeals');
      setAppeals(res.appeals);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  useEffect(() => { void load(); }, []);

  async function decide(id: string, decision: 'APPROVED' | 'REJECTED') {
    try {
      await adminFetch(`/admin/appeals/${id}/decide`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({ decision, note: `Reviewed via admin portal (${decision})` }),
      });
      await load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold text-brand-950">Appeals Queue</h1>
      <p className="text-xs text-ink-500">Segregation of duties applies: original issuer cannot review their own appeal.</p>
      {msg && <p className="text-sm text-danger-500">{msg}</p>}
      <div className="space-y-2">
        {appeals.length === 0 ? (
          <p className="text-sm text-ink-500">No open appeals.</p>
        ) : (
          appeals.map((a) => (
            <div key={a._id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <div>
                <p className="font-bold">{a.enforcement_type}</p>
                <p className="text-xs text-ink-700">{a.statement}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => decide(a._id, 'APPROVED')} className="rounded-full bg-success-600 px-3 py-1 text-xs font-bold text-white">Approve</button>
                <button onClick={() => decide(a._id, 'REJECTED')} className="rounded-full bg-danger-500 px-3 py-1 text-xs font-bold text-white">Reject</button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
