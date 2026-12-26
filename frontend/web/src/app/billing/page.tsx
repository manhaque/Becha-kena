'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { Badge, Button, Card, EmptyState, Spinner, useToast } from '@/components/ui';
import { apiFetch } from '@/lib/apiClient';
import { mapApiError } from '@/lib/errors';
import { formatBDT } from '@/lib/format';
import type { SellerInvoice } from '@/types/api';

function BillingContent() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const query = useQuery<SellerInvoice[]>({
    queryKey: ['seller', 'invoices'],
    queryFn: async () => (await apiFetch<{ invoices: SellerInvoice[] }>('/seller/invoices')).invoices,
  });

  const invoices = query.data ?? [];
  const totalDue = invoices.filter((i) => ['PENDING', 'OVERDUE'].includes(i.status)).reduce((s, i) => s + i.total_bdt, 0);
  const overdueTotal = invoices.filter((i) => i.status === 'OVERDUE').reduce((s, i) => s + i.total_bdt, 0);
  const paidTotal = invoices.filter((i) => i.status === 'PAID').reduce((s, i) => s + i.total_bdt, 0);

  async function checkout(invoiceId: string, provider: 'SSLCOMMERZ' | 'BKASH') {
    try {
      const res = await apiFetch<{ checkoutUrl: string }>(`/seller/invoices/${invoiceId}/checkout`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({ provider }),
      });
      window.location.assign(res.checkoutUrl);
    } catch (err) {
      toast({ title: 'Checkout failed', description: mapApiError(err).message, tone: 'error' });
    }
  }

  async function dispute(invoiceId: string) {
    try {
      await apiFetch(`/seller/invoices/${invoiceId}/dispute`, { method: 'POST', idempotent: true });
      toast({ title: 'Dispute opened', tone: 'success' });
      await queryClient.invalidateQueries({ queryKey: ['seller', 'invoices'] });
    } catch (err) {
      toast({ title: 'Dispute failed', description: mapApiError(err).message, tone: 'error' });
    }
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-10 md:px-6">
      <div>
        <h1 className="text-3xl font-extrabold text-ink-900">Seller Flat-Fee Billing</h1>
        <p className="text-sm text-ink-500">Posting is free. You only pay a small flat fee after an item is marked sold.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><p className="text-xs font-semibold text-ink-500">Total Due</p><p className="mt-1 text-2xl font-extrabold text-brand-700">{formatBDT(totalDue)}</p></Card>
        <Card><p className="text-xs font-semibold text-ink-500">Overdue</p><p className="mt-1 text-2xl font-extrabold text-danger-500">{formatBDT(overdueTotal)}</p></Card>
        <Card><p className="text-xs font-semibold text-ink-500">Paid Total</p><p className="mt-1 text-2xl font-extrabold text-success-600">{formatBDT(paidTotal)}</p></Card>
      </div>

      {query.isLoading ? (
        <div className="flex justify-center py-12"><Spinner className="h-7 w-7" /></div>
      ) : invoices.length === 0 ? (
        <EmptyState title="No invoices yet" description="Invoices appear here after you mark a listing as sold." />
      ) : (
        <div className="space-y-3">
          {invoices.map((inv) => (
            <Card key={inv._id} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-ink-900">{inv.invoice_number}</span>
                  <Badge variant={inv.status === 'OVERDUE' ? 'danger' : inv.status === 'PAID' ? 'verified' : 'status'}>
                    {inv.status}
                  </Badge>
                  {inv.dispute.status !== 'NONE' && <Badge variant="negotiable">Dispute: {inv.dispute.status}</Badge>}
                </div>
                <p className="mt-1 text-sm text-ink-700">
                  {formatBDT(inv.base_bdt)} + {formatBDT(inv.vat_bdt)} VAT = <strong>{formatBDT(inv.total_bdt)}</strong>
                </p>
                <p className="text-xs text-ink-500">Due: {new Date(inv.due_at).toLocaleDateString('en-BD')}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                {['PENDING', 'OVERDUE'].includes(inv.status) && (
                  <>
                    <Button size="sm" onClick={() => checkout(inv._id, 'SSLCOMMERZ')}>Pay SSLCommerz</Button>
                    <Button size="sm" variant="dark" onClick={() => checkout(inv._id, 'BKASH')}>Pay bKash</Button>
                  </>
                )}
                {inv.dispute.status === 'NONE' && inv.status !== 'VOIDED' && (
                  <Button size="sm" variant="ghost" onClick={() => dispute(inv._id)}>Dispute</Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function BillingPage() {
  return (
    <RequireAuth>
      <BillingContent />
    </RequireAuth>
  );
}
