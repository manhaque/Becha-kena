'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';

interface Proposal {
  _id: string;
  type: string;
  target_user_id: string;
  proposer_id: string;
  justification: string;
  status: string;
}

export default function BanProposalsPage() {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [currentAdminId, setCurrentAdminId] = useState<string>('');
  const [msg, setMsg] = useState('');

  async function load() {
    try {
      const profileRaw = sessionStorage.getItem('bk_admin_profile');
      if (profileRaw) setCurrentAdminId((JSON.parse(profileRaw) as { _id?: string })._id ?? '');
      const res = await adminFetch<{ proposals: Proposal[] }>('/admin/enforcement/ban-proposals');
      setProposals(res.proposals);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  useEffect(() => { void load(); }, []);

  async function decide(id: string, decision: 'APPROVE' | 'REJECT') {
    try {
      await adminFetch(`/admin/enforcement/ban-proposals/${id}/decide`, {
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
      <h1 className="text-2xl font-extrabold text-brand-950">Four-Eyes Ban Proposals</h1>
      <p className="text-xs text-ink-500">Permanent NID bans require two distinct admins (proposer ≠ approver).</p>
      {msg && <p className="text-sm text-danger-500">{msg}</p>}
      <div className="space-y-2">
        {proposals.length === 0 ? (
          <p className="text-sm text-ink-500">No pending ban proposals.</p>
        ) : (
          proposals.map((p) => (
            <div key={p._id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <div>
                <p className="font-bold">{p.type} — Target {p.target_user_id}</p>
                <p className="text-xs text-ink-700">{p.justification}</p>
              </div>
              <div className="flex gap-2">
                {p.proposer_id !== currentAdminId ? (
                  <button onClick={() => decide(p._id, 'APPROVE')} className="rounded-full bg-danger-500 px-3 py-1 text-xs font-bold text-white">Approve Ban</button>
                ) : (
                  <span className="text-xs font-semibold text-ink-500">Awaiting second admin</span>
                )}
                <button onClick={() => decide(p._id, 'REJECT')} className="rounded-full border px-3 py-1 text-xs font-bold">Reject</button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
