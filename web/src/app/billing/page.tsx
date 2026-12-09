'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/apiClient';

interface Invoice {
  _id: string;
  invoice_number: string;
  total_bdt: number;
  status: string;
}

export default function BillingPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ invoices: Invoice[] }>('/seller/invoices')
      .then((res) => setInvoices(res.invoices))
      .catch((err: Error) => setError(err.message));
  }, []);

  async function handleCheckout(invoiceId: string, provider: 'SSLCOMMERZ' | 'BKASH') {
    try {
      const res = await apiFetch<{ checkoutUrl: string }>(`/seller/invoices/${invoiceId}/checkout`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({ provider }),
      });
      window.location.href = res.checkoutUrl;
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Seller Flat-Fee Invoices</h1>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="space-y-2">
        {invoices.map((inv) => (
          <div key={inv._id} className="rounded border bg-white p-4 flex justify-between items-center">
            <div>
              <div className="font-semibold">{inv.invoice_number}</div>
              <div className="text-sm text-slate-600">৳{inv.total_bdt} • {inv.status}</div>
            </div>
            {['PENDING', 'OVERDUE'].includes(inv.status) && (
              <div className="flex gap-2">
                <button onClick={() => handleCheckout(inv._id, 'SSLCOMMERZ')} className="rounded bg-emerald-600 px-3 py-1 text-xs text-white">Pay SSLCommerz</button>
                <button onClick={() => handleCheckout(inv._id, 'BKASH')} className="rounded bg-pink-600 px-3 py-1 text-xs text-white">Pay bKash</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
