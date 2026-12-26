'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCircle2 } from 'lucide-react';
import { Button, useToast } from '@/components/ui';
import { useSession } from '@/features/auth/useSession';
import { apiFetch } from '@/lib/apiClient';
import { mapApiError } from '@/lib/errors';
import type { PendingSaleConfirmation } from '@/types/api';

export function PendingSaleBanner() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const query = useQuery<PendingSaleConfirmation[]>({
    queryKey: ['sale-confirmations', 'pending'],
    queryFn: async () => {
      const res = await apiFetch<{ items: PendingSaleConfirmation[] }>('/sale-confirmations/pending');
      return res.items;
    },
    enabled: Boolean(user),
  });

  if (!user || !query.data || query.data.length === 0) return null;

  async function respond(id: string, decision: 'CONFIRMED' | 'DECLINED') {
    setBusyId(id);
    try {
      await apiFetch(`/sale-confirmations/${id}/respond`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({ decision }),
      });
      toast({
        title: decision === 'CONFIRMED' ? 'Sale confirmed' : 'Response recorded',
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['sale-confirmations', 'pending'] });
    } catch (err) {
      toast({ title: 'Could not respond', description: mapApiError(err).message, tone: 'error' });
    } finally {
      setBusyId(null);
    }
  }

  const item = query.data[0];

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-4 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-500/30 bg-brand-100/70 px-4 py-3">
        <p className="text-sm text-brand-950">
          Did you buy <strong>{item.listing?.title ?? 'this item'}</strong> from{' '}
          <strong>{item.seller?.display_name ?? 'the seller'}</strong>?
        </p>
        <div className="flex gap-2">
          <Button size="sm" loading={busyId === item._id} onClick={() => respond(item._id, 'CONFIRMED')}>
            Yes, I bought it
          </Button>
          <Button size="sm" variant="ghost" disabled={busyId === item._id} onClick={() => respond(item._id, 'DECLINED')}>
            No
          </Button>
        </div>
      </div>
    </div>
  );
}

export function NotifyReplyCard() {
  const { user } = useSession();
  const { toast } = useToast();
  const [enabled, setEnabled] = useState(false);

  if (!user) return null;

  async function enableAlerts() {
    try {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          toast({ title: 'Notifications blocked', description: 'You can enable them in browser settings.', tone: 'info' });
          return;
        }
      }
      const fp = localStorage.getItem('bk_device_fp') ?? crypto.randomUUID();
      await apiFetch('/account/devices', {
        method: 'POST',
        body: JSON.stringify({ fingerprint_hash: fp, platform: 'WEB' }),
      });
      setEnabled(true);
      toast({ title: 'Reply alerts enabled!', tone: 'success' });
    } catch (err) {
      toast({ title: 'Failed', description: mapApiError(err).message, tone: 'error' });
    }
  }

  return (
    <div className="flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-br from-brand-950 to-brand-700 p-6 text-white">
      <div className="space-y-2">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-400/20 text-accent-400">
          {enabled ? <CheckCircle2 className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
        </span>
        <h3 className="text-xl font-extrabold">Never Miss a Reply</h3>
        <p className="text-sm text-brand-100/80">
          Get instant browser alerts when verified buyers or sellers message you.
        </p>
      </div>
      <Button variant="accent" onClick={enableAlerts} disabled={enabled}>
        {enabled ? 'Alerts Enabled' : 'Enable Notifications'}
      </Button>
    </div>
  );
}
