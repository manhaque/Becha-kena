'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';

interface InvoiceDispute {
  _id: string;
  invoice_number: string;
  total_bdt: number;
  status: string;
  dispute: { status: string; opened_at: string | null };
}

export default function FeeDisputesPage() {
  const [items, setItems] = useState<InvoiceDispute[]>([]);
  const [msg, setMsg] = useState('');

  async function load() {
    try {
      const res = await adminFetch<{ disputes: InvoiceDispute[] }>('/admin/invoices/disputes');
      setItems(res.disputes);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function decide(id: string, decision: 'WAIVED' | 'UPHELD') {
    try {
      await adminFetch(`/admin/invoices/${id}/dispute-decision`, {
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
      <h1 className="text-2xl font-extrabold text-brand-950">Seller Fee Disputes</h1>
      {msg && <p className="text-sm text-danger-500">{msg}</p>}
      <div className="space-y-2">
        {items.length === 0 ? (
          <p className="text-sm text-ink-500">No open fee disputes.</p>
        ) : (
          items.map((inv) => (
            <div key={inv._id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <div>
                <p className="font-bold">{inv.invoice_number} — ৳{inv.total_bdt}</p>
                <p className="text-xs text-ink-500">
                  Invoice: {inv.status} • Dispute: {inv.dispute.status}
                  {inv.dispute.opened_at ? ` • Opened ${new Date(inv.dispute.opened_at).toLocaleDateString()}` : ''}
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => decide(inv._id, 'WAIVED')} className="rounded-full bg-success-600 px-3 py-1 text-xs font-bold text-white">
                  Waive Fee
                </button>
                <button onClick={() => decide(inv._id, 'UPHELD')} className="rounded-full bg-danger-500 px-3 py-1 text-xs font-bold text-white">
                  Uphold Fee
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
