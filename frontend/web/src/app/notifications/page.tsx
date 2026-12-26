'use client';

import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { Badge, Button, Card, EmptyState, Spinner } from '@/components/ui';
import { apiFetch } from '@/lib/apiClient';
import { formatRelative } from '@/lib/format';
import type { NotificationItem } from '@/types/api';

function NotificationsContent() {
  const queryClient = useQueryClient();

  const query = useQuery<NotificationItem[]>({
    queryKey: ['notifications'],
    queryFn: async () => (await apiFetch<{ items: NotificationItem[] }>('/notifications?limit=30')).items,
  });

  async function markAllRead() {
    await apiFetch('/notifications/read', { method: 'POST', body: JSON.stringify({}) });
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }

  const items = query.data ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold text-ink-900">Notifications</h1>
        {items.some((n) => !n.read_at) && (
          <Button size="sm" variant="ghost" onClick={markAllRead}>Mark all read</Button>
        )}
      </div>

      {query.isLoading ? (
        <div className="flex justify-center py-10"><Spinner className="h-7 w-7" /></div>
      ) : items.length === 0 ? (
        <EmptyState icon={<Bell className="h-8 w-8" />} title="All caught up" description="Updates about your ads, KYC, chats, and invoices appear here." />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <Card key={n._id} className={n.read_at ? 'opacity-80' : 'border border-brand-500/40'}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-ink-900">{n.title}</span>
                    {!n.read_at && <Badge variant="status">New</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-ink-700">{n.body}</p>
                  <p className="mt-1 text-xs text-ink-500">{formatRelative(n.created_at)}</p>
                </div>
                {n.deep_link && (
                  <Link href={n.deep_link} className="shrink-0 text-xs font-bold text-brand-700 hover:underline">
                    Open →
                  </Link>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <RequireAuth>
      <NotificationsContent />
    </RequireAuth>
  );
}
