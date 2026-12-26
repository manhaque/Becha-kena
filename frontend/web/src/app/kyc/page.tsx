'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, ShieldCheck, XCircle } from 'lucide-react';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { Badge, Button, Card, Checkbox, Input, useToast } from '@/components/ui';
import { useSession } from '@/features/auth/useSession';
import { apiFetch, ApiClientError } from '@/lib/apiClient';
import { mapApiError } from '@/lib/errors';
import type { KycSubmissionSummary } from '@/types/api';

function KycContent() {
  const { user, refresh } = useSession();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [nidNumber, setNidNumber] = useState('');
  const [fullName, setFullName] = useState('');
  const [dob, setDob] = useState('');
  const [selfie, setSelfie] = useState<File | null>(null);
  const [biometricConsent, setBiometricConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');

  const latestQuery = useQuery<KycSubmissionSummary | null>({
    queryKey: ['kyc', 'latest'],
    queryFn: async () => {
      try {
        const res = await apiFetch<{ submission: KycSubmissionSummary }>('/kyc/submissions/latest');
        return res.submission;
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 404) return null;
        throw err;
      }
    },
    enabled: Boolean(user),
  });

  const latest = latestQuery.data;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setErrorCode('');
    if (!selfie) {
      setError('Please upload a clear selfie photo for Porichoy face matching.');
      return;
    }
    if (!biometricConsent) {
      setError('Please acknowledge biometric face-match processing.');
      return;
    }

    const fd = new FormData();
    fd.append('nid_number', nidNumber.trim());
    fd.append('typed_full_name', fullName.trim());
    fd.append('typed_dob', dob);
    fd.append('submission_type', latest?.status === 'REJECTED' ? 'RESUBMIT' : 'NEW');
    fd.append('selfie', selfie);

    setLoading(true);
    try {
      const res = await apiFetch<{ status: string; rejectReason?: string | null }>('/kyc/submissions', {
        method: 'POST',
        idempotent: true,
        body: fd,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['kyc', 'latest'] }),
        refresh(),
      ]);
      if (res.status === 'APPROVED') {
        toast({ title: 'NID Verified!', description: 'You can now post ads and chat.', tone: 'success' });
      } else if (res.status === 'REJECTED') {
        toast({ title: 'Verification failed', description: res.rejectReason ?? 'Mismatch', tone: 'error' });
      } else {
        toast({ title: 'Sent for manual review', description: 'Usually reviewed within 24 hours.', tone: 'info' });
      }
    } catch (err) {
      if (err instanceof ApiClientError) setErrorCode(err.payload.code);
      setError(mapApiError(err).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div className="space-y-2">
        <h1 className="text-3xl font-extrabold text-ink-900">NID Verification (Porichoy e-KYC)</h1>
        <p className="text-sm text-ink-500">
          Your NID, name, date of birth, and selfie are verified directly with Porichoy. Unclear results fall back to manual admin review.
        </p>
      </div>

      {latest?.status === 'APPROVED' && (
        <Card className="border border-success-600/30 bg-success-100/50 space-y-3">
          <div className="flex items-center gap-2 text-success-600 font-bold">
            <CheckCircle2 className="h-5 w-5" /> Your identity is verified
          </div>
          <p className="text-sm text-ink-700">NID ending in <strong>****{latest.nid_last4 ?? '????'}</strong> • Verified via {latest.verification_method}</p>
          <div className="flex gap-2">
            <Button href="/sell">Post Your First Ad</Button>
            <Button href="/search" variant="ghost">Browse Listings</Button>
          </div>
        </Card>
      )}

      {latest?.status === 'PENDING' && (
        <Card className="border border-brand-500/30 bg-brand-100/50 space-y-2">
          <div className="flex items-center gap-2 font-bold text-brand-700">
            <Clock className="h-5 w-5" /> Manual review in progress
          </div>
          <p className="text-sm text-ink-700">
            Our team is reviewing your details (NID ****{latest.nid_last4 ?? '????'}). This usually takes up to 24 hours.
          </p>
        </Card>
      )}

      {latest?.status === 'REJECTED' && (
        <Card className="border border-danger-500/30 bg-danger-100/60 space-y-2">
          <div className="flex items-center gap-2 font-bold text-danger-500">
            <XCircle className="h-5 w-5" /> Previous attempt was rejected
          </div>
          <p className="text-sm text-ink-700">Reason: {latest.reject_reason ?? 'Data or face mismatch'}. You can submit again below.</p>
        </Card>
      )}

      {latest?.status !== 'APPROVED' && latest?.status !== 'PENDING' && (
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-brand-700" />
            <h2 className="text-base font-bold text-ink-900">Submit your details</h2>
            <Badge variant="status">Porichoy</Badge>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-ink-700">NID Number (10, 13, or 17 digits)</label>
              <Input value={nidNumber} onChange={(e) => setNidNumber(e.target.value)} placeholder="1234567890" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-ink-700">Full Name (exactly as on NID)</label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Rahim Ahmed" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-ink-700">Date of Birth</label>
              <Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-ink-700">Clear Selfie Photo (Face Match, ≤ 8 MB)</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setSelfie(e.target.files?.[0] ?? null)}
                className="w-full rounded-xl border border-ink-300 bg-white p-2.5 text-sm"
                required
              />
            </div>
            <label className="flex items-start gap-2 text-xs text-ink-700">
              <Checkbox checked={biometricConsent} onChange={(e) => setBiometricConsent(e.target.checked)} />
              <span>I consent to one-time NID and selfie face-match verification via Porichoy. Raw NID numbers are never stored.</span>
            </label>

            {error && (
              <div className="rounded-xl bg-danger-100 px-3 py-2 text-xs font-semibold text-danger-500">
                {error}
                {errorCode === 'NID_ALREADY_REGISTERED' && (
                  <Link href="/verify/dispute" className="ml-2 underline text-brand-700">
                    Open NID Dispute →
                  </Link>
                )}
              </div>
            )}

            <Button type="submit" loading={loading} className="w-full" size="lg">
              {loading ? 'Verifying with Porichoy…' : 'Verify My NID'}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}

export default function KycPage() {
  return (
    <RequireAuth>
      <KycContent />
    </RequireAuth>
  );
}
