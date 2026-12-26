'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Button, Card } from '@/components/ui';

function ReturnContent() {
  const sp = useSearchParams();
  const status = sp.get('status') ?? 'success';
  const invoice = sp.get('invoice') ?? '';
  const ok = status === 'success';

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <Card className="space-y-4 text-center">
        {ok ? (
          <CheckCircle2 className="mx-auto h-12 w-12 text-success-600" />
        ) : (
          <XCircle className="mx-auto h-12 w-12 text-danger-500" />
        )}
        <h1 className="text-2xl font-extrabold text-ink-900">
          {ok ? 'Payment Received' : 'Payment Not Completed'}
        </h1>
        <p className="text-sm text-ink-500">
          {invoice ? `Invoice ${invoice}` : 'Your invoice status will update shortly.'}
        </p>
        <Button href="/billing">Back to Billing</Button>
      </Card>
    </div>
  );
}

export default function BillingReturnPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-ink-500">Loading...</div>}>
      <ReturnContent />
    </Suspense>
  );
}
