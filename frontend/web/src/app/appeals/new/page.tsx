'use client';

import { Suspense, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { Button, Card, Input, Select, Textarea, useToast } from '@/components/ui';
import { apiFetch } from '@/lib/apiClient';
import { mapApiError } from '@/lib/errors';

function NewAppealForm() {
  const sp = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();

  const [type, setType] = useState(sp.get('type') ?? 'SUSPENSION');
  const [enforcementId, setEnforcementId] = useState(sp.get('id') ?? '');
  const [statement, setStatement] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiFetch('/appeals', {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({
          enforcement_type: type,
          enforcement_id: enforcementId.trim(),
          statement: statement.trim(),
        }),
      });
      toast({ title: 'Appeal submitted', tone: 'success' });
      router.push('/appeals');
    } catch (err) {
      toast({ title: 'Submission failed', description: mapApiError(err).message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <Card className="space-y-4">
        <h1 className="text-2xl font-extrabold text-ink-900">File an Appeal</h1>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="SUSPENSION">Suspension</option>
            <option value="PERMANENT_BAN">Permanent Ban</option>
            <option value="LISTING_REMOVAL">Listing Removal</option>
            <option value="FEE_INVOICE">Fee Invoice</option>
          </Select>
          <Input value={enforcementId} onChange={(e) => setEnforcementId(e.target.value)} placeholder="Reference ID" required />
          <Textarea value={statement} onChange={(e) => setStatement(e.target.value)} placeholder="Explain clearly why this decision should be reviewed (min 10 chars)" minLength={10} maxLength={1000} required />
          <Button type="submit" loading={loading} className="w-full">Submit Appeal</Button>
        </form>
      </Card>
    </div>
  );
}

export default function NewAppealPage() {
  return (
    <RequireAuth>
      <Suspense fallback={<div className="py-12 text-center text-sm text-ink-500">Loading...</div>}>
        <NewAppealForm />
      </Suspense>
    </RequireAuth>
  );
}
