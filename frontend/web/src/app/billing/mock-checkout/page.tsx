'use client';

import { Suspense, useState } from 'react';
import { notFound, useRouter, useSearchParams } from 'next/navigation';
import { CreditCard } from 'lucide-react';
import { Button, Card, useToast } from '@/components/ui';
import { API_BASE_URL } from '@/lib/apiClient';
import { formatBDT } from '@/lib/format';

function MockCheckoutContent() {
  const sp = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  const provider = (sp.get('provider') ?? 'SSLCOMMERZ').toUpperCase();
  const invoice = sp.get('invoice') ?? '';
  const amount = Number(sp.get('amount') ?? '0');

  async function simulate(status: 'PAID' | 'FAILED') {
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE_URL}/webhooks/payments/${provider.toLowerCase()}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Signature': 'mock-valid-signature',
        },
        body: JSON.stringify({
          invoiceNumber: invoice,
          gatewayTxId: `mock_tx_${Date.now()}`,
          amountBdt: amount,
          status,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error?.message ?? 'Webhook simulation failed');
      }
      router.push(`/billing/return?status=${status === 'PAID' ? 'success' : 'fail'}&invoice=${encodeURIComponent(invoice)}`);
    } catch (err) {
      toast({ title: 'Simulation failed', description: (err as Error).message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card className="space-y-5 text-center">
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-100 text-brand-700">
          <CreditCard className="h-6 w-6" />
        </span>
        <div>
          <span className="rounded-full bg-warning-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">DEV MOCK ONLY</span>
          <h1 className="mt-2 text-2xl font-extrabold text-ink-900">{provider} Checkout</h1>
          <p className="mt-1 text-sm text-ink-500">Invoice: <strong>{invoice || 'N/A'}</strong></p>
          <p className="mt-2 text-3xl font-extrabold text-brand-700">{formatBDT(amount)}</p>
        </div>
        <div className="flex flex-col gap-2">
          <Button loading={busy} onClick={() => simulate('PAID')} className="w-full">
            Simulate Successful Payment
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => simulate('FAILED')} className="w-full">
            Simulate Failed Payment
          </Button>
          <Button variant="ghost" href={`/billing/return?status=cancel&invoice=${encodeURIComponent(invoice)}`} className="w-full">
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default function MockCheckoutPage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-sm text-ink-500">Loading...</div>}>
      <MockCheckoutContent />
    </Suspense>
  );
}
