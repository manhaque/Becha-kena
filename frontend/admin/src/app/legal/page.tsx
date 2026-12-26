'use client';

import { useState, type FormEvent } from 'react';
import { adminFetch } from '@/lib/adminApi';

export default function LegalRequestsPage() {
  const [authority, setAuthority] = useState('');
  const [caseRef, setCaseRef] = useState('');
  const [targetUserId, setTargetUserId] = useState('');
  const [signoff, setSignoff] = useState('');
  const [msg, setMsg] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await adminFetch('/admin/legal-requests', {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({
          authority,
          case_ref: caseRef,
          target_user_id: targetUserId,
          scope_fields: ['display_name', 'verified_at'],
          legal_signoff_ref: signoff,
        }),
      });
      setMsg('Legal request logged and audited.');
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-lg rounded-2xl bg-white p-6 shadow-sm space-y-4">
      <h1 className="text-2xl font-extrabold text-brand-950">Legal Requests (Super Admin)</h1>
      <p className="text-xs text-danger-500 font-semibold">Every legal disclosure request is permanently recorded in audit_logs.</p>
      <form onSubmit={handleSubmit} className="space-y-3">
        <input value={authority} onChange={(e) => setAuthority(e.target.value)} placeholder="Requesting Authority" className="w-full rounded-xl border px-3 py-2 text-sm" required />
        <input value={caseRef} onChange={(e) => setCaseRef(e.target.value)} placeholder="Case Reference" className="w-full rounded-xl border px-3 py-2 text-sm" required />
        <input value={targetUserId} onChange={(e) => setTargetUserId(e.target.value)} placeholder="Target User ID" className="w-full rounded-xl border px-3 py-2 text-sm" required />
        <input value={signoff} onChange={(e) => setSignoff(e.target.value)} placeholder="Legal Sign-Off Reference" className="w-full rounded-xl border px-3 py-2 text-sm" required />
        <button type="submit" className="rounded-full bg-brand-950 px-5 py-2 text-sm font-bold text-white">Create Legal Request</button>
      </form>
      {msg && <p className="text-sm text-ink-700">{msg}</p>}
    </div>
  );
}
