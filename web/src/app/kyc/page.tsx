'use client';

import { useState, type FormEvent } from 'react';
import { apiFetch } from '@/lib/apiClient';

export default function KycPage() {
  const [nidNumber, setNidNumber] = useState('');
  const [fullName, setFullName] = useState('');
  const [dob, setDob] = useState('');
  const [front, setFront] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);
  const [video, setVideo] = useState<File | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!front || !back || !video) {
      setStatusMsg('Please attach NID front, NID back, and selfie video.');
      return;
    }
    const fd = new FormData();
    fd.append('nid_number', nidNumber);
    fd.append('typed_full_name', fullName);
    fd.append('typed_dob', dob);
    fd.append('submission_type', 'NEW');
    fd.append('challenge_code', '1234');
    fd.append('front', front);
    fd.append('back', back);
    fd.append('video', video);

    try {
      const res = await apiFetch<{ submissionId: string; status: string }>('/kyc/submissions', {
        method: 'POST',
        idempotent: true,
        body: fd,
      });
      setStatusMsg(`Submitted for Manual Review (${res.status}) - ID: ${res.submissionId}`);
    } catch (err) {
      setStatusMsg((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-lg rounded border bg-white p-6 space-y-4">
      <h1 className="text-xl font-bold">Manual NID Verification (KYC)</h1>
      <p className="text-xs text-slate-500">Uploads go directly to our encrypted API; reviewed manually by our verification team.</p>
      <form onSubmit={handleSubmit} className="space-y-3">
        <input value={nidNumber} onChange={(e) => setNidNumber(e.target.value)} placeholder="10/13/17-digit NID" className="w-full rounded border px-3 py-2" required />
        <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name as on NID" className="w-full rounded border px-3 py-2" required />
        <input value={dob} onChange={(e) => setDob(e.target.value)} placeholder="Date of Birth (YYYY-MM-DD)" className="w-full rounded border px-3 py-2" required />
        <label className="block text-sm">NID Front: <input type="file" accept="image/*" onChange={(e) => setFront(e.target.files?.[0] ?? null)} required /></label>
        <label className="block text-sm">NID Back: <input type="file" accept="image/*" onChange={(e) => setBack(e.target.files?.[0] ?? null)} required /></label>
        <label className="block text-sm">Liveness Video/Selfie: <input type="file" onChange={(e) => setVideo(e.target.files?.[0] ?? null)} required /></label>
        <button type="submit" className="w-full rounded bg-emerald-600 py-2 text-white font-medium">Submit KYC</button>
      </form>
      {statusMsg && <p className="text-sm text-slate-700">{statusMsg}</p>}
    </div>
  );
}
