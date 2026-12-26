'use client';

import { useState, type FormEvent } from 'react';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { Button, Card, FileDrop, Input, useToast } from '@/components/ui';
import { apiFetch } from '@/lib/apiClient';
import { mapApiError } from '@/lib/errors';

function DisputeForm() {
  const { toast } = useToast();
  const [nidNumber, setNidNumber] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setStatusMsg('');
    const fd = new FormData();
    fd.append('nid_number', nidNumber);
    files.slice(0, 3).forEach((f) => fd.append('evidence', f));

    try {
      const res = await apiFetch<{ disputeId: string; status: string }>('/kyc/disputes', {
        method: 'POST',
        idempotent: true,
        body: fd,
      });
      setStatusMsg(`Dispute submitted (${res.status}) — ID: ${res.disputeId}`);
      toast({ title: 'NID dispute submitted', tone: 'success' });
    } catch (err) {
      setStatusMsg(mapApiError(err).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <Card className="space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">Submit NID Ownership Dispute</h1>
          <p className="mt-1 text-sm text-ink-500">
            If your NID is already linked to another account, upload up to 3 supporting documents for manual review.
          </p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input value={nidNumber} onChange={(e) => setNidNumber(e.target.value)} placeholder="10, 13, or 17-digit NID" required />
          <FileDrop files={files} onChange={setFiles} maxFiles={3} maxSizeMb={8} label="Upload up to 3 evidence photos" />
          <Button type="submit" loading={loading} className="w-full">Submit Dispute</Button>
        </form>
        {statusMsg && <p className="rounded-xl bg-brand-100/70 px-3 py-2 text-xs font-semibold text-brand-950">{statusMsg}</p>}
      </Card>
    </div>
  );
}

export default function VerifyDisputePage() {
  return (
    <RequireAuth>
      <DisputeForm />
    </RequireAuth>
  );
}
