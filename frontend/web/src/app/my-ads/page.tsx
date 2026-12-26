'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { Badge, Button, Card, Countdown, EmptyState, Modal, Tabs, useToast } from '@/components/ui';
import { apiFetch } from '@/lib/apiClient';
import { mapApiError } from '@/lib/errors';
import { formatBDT } from '@/lib/format';
import type { ListingItem, SellerInvoice } from '@/types/api';

function MyAdsContent() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [tab, setTab] = useState('ACTIVE');
  const [soldTarget, setSoldTarget] = useState<ListingItem | null>(null);
  const [invoiceResult, setInvoiceResult] = useState<SellerInvoice | null>(null);

  const query = useQuery<ListingItem[]>({
    queryKey: ['listings', 'mine'],
    queryFn: async () => (await apiFetch<{ listings: ListingItem[] }>('/listings/mine')).listings,
  });

  const all = query.data ?? [];
  const filtered = all.filter((l) => {
    if (tab === 'ACTIVE') return l.status === 'ACTIVE';
    if (tab === 'PENDING') return ['PENDING_CHECK', 'FLAGGED_REVIEW'].includes(l.status);
    if (tab === 'SOLD') return l.status === 'SOLD';
    if (tab === 'EXPIRED') return l.status === 'EXPIRED';
    return ['REJECTED', 'REMOVED_BY_ADMIN', 'HIDDEN_SUSPENSION'].includes(l.status);
  });

  async function refreshAll() {
    await queryClient.invalidateQueries({ queryKey: ['listings', 'mine'] });
    await queryClient.invalidateQueries({ queryKey: ['me'] });
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/listings/${id}`, { method: 'DELETE', idempotent: true });
      toast({ title: 'Listing deleted', tone: 'success' });
      await refreshAll();
    } catch (err) {
      toast({ title: 'Delete failed', description: mapApiError(err).message, tone: 'error' });
    }
  }

  async function handleRenew(id: string) {
    try {
      await apiFetch(`/listings/${id}/renew`, { method: 'POST', idempotent: true });
      toast({ title: 'Listing renewed!', tone: 'success' });
      await refreshAll();
    } catch (err) {
      toast({ title: 'Renew failed', description: mapApiError(err).message, tone: 'error' });
    }
  }

  async function confirmMarkSold() {
    if (!soldTarget) return;
    try {
      const res = await apiFetch<{ invoice: SellerInvoice }>(`/listings/${soldTarget._id}/mark-sold`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({}),
      });
      setSoldTarget(null);
      setInvoiceResult(res.invoice);
      toast({ title: 'Marked as sold', tone: 'success' });
      await refreshAll();
    } catch (err) {
      toast({ title: 'Failed', description: mapApiError(err).message, tone: 'error' });
    }
  }

  async function handleUndoSold(id: string) {
    try {
      await apiFetch(`/listings/${id}/undo-sold`, { method: 'POST', idempotent: true });
      toast({ title: 'Restored to Active!', tone: 'success' });
      await refreshAll();
    } catch (err) {
      toast({ title: 'Undo failed', description: mapApiError(err).message, tone: 'error' });
    }
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-10 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold text-ink-900">My Ads</h1>
        <Button href="/sell">+ Post Ad</Button>
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'ACTIVE', label: 'Active', count: all.filter((l) => l.status === 'ACTIVE').length },
          { value: 'PENDING', label: 'Pending', count: all.filter((l) => ['PENDING_CHECK', 'FLAGGED_REVIEW'].includes(l.status)).length },
          { value: 'SOLD', label: 'Sold', count: all.filter((l) => l.status === 'SOLD').length },
          { value: 'EXPIRED', label: 'Expired', count: all.filter((l) => l.status === 'EXPIRED').length },
          { value: 'OTHER', label: 'Rejected/Removed' },
        ]}
      />

      {filtered.length === 0 ? (
        <EmptyState title="No ads in this tab" action={<Button href="/sell" size="sm">Post an Ad</Button>} />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const undoUntil = item.sold_at ? new Date(new Date(item.sold_at).getTime() + 24 * 3600 * 1000).toISOString() : null;
            const canUndo = undoUntil && new Date(undoUntil).getTime() > Date.now();
            return (
              <Card key={item._id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <Link href={`/my-ads/${item._id}`} className="text-base font-bold text-ink-900 hover:text-brand-700">
                    {item.title}
                  </Link>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-extrabold text-brand-700">{formatBDT(item.price_bdt)}</span>
                    <Badge variant="status">{item.status}</Badge>
                    <span className="text-xs text-ink-500">{item.area}, {item.city}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {item.status === 'ACTIVE' && (
                    <>
                      <Button size="sm" variant="accent" onClick={() => setSoldTarget(item)}>Mark Sold</Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(item._id)}>Delete</Button>
                    </>
                  )}
                  {item.status === 'SOLD' && canUndo && undoUntil && (
                    <Button size="sm" variant="dark" onClick={() => handleUndoSold(item._id)}>
                      Undo Sold (<Countdown targetIso={undoUntil} />)
                    </Button>
                  )}
                  {item.status === 'EXPIRED' && (
                    <Button size="sm" onClick={() => handleRenew(item._id)}>Renew</Button>
                  )}
                  {['REJECTED', 'REMOVED_BY_ADMIN'].includes(item.status) && (
                    <Button size="sm" variant="ghost" href={`/appeals/new?type=LISTING_REMOVAL&id=${item._id}`}>Appeal</Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={Boolean(soldTarget)} onClose={() => setSoldTarget(null)} title="Mark as Sold">
        <p className="mb-4 text-sm text-ink-700">
          Mark <strong>{soldTarget?.title}</strong> as sold? A small seller flat-fee invoice will be issued (or settled with any available credit). You have 24 hours to undo this.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setSoldTarget(null)}>Cancel</Button>
          <Button onClick={confirmMarkSold}>Confirm Sold</Button>
        </div>
      </Modal>

      <Modal open={Boolean(invoiceResult)} onClose={() => setInvoiceResult(null)} title="Sale Recorded & Fee Invoice">
        <div className="space-y-3 text-sm text-ink-700">
          <p>Invoice <strong>{invoiceResult?.invoice_number}</strong> has been created.</p>
          <p>Amount: <strong>{formatBDT(invoiceResult?.total_bdt ?? 0)}</strong> • Status: <Badge variant="status">{invoiceResult?.status}</Badge></p>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setInvoiceResult(null)}>Close</Button>
            <Button href="/billing">Go to Billing</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function MyAdsPage() {
  return (
    <RequireAuth>
      <MyAdsContent />
    </RequireAuth>
  );
}
