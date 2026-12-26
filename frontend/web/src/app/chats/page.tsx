'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { MessageSquare } from 'lucide-react';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { PendingSaleBanner } from '@/components/listing/HomeClientIslands';
import { Badge, Button, Card, EmptyState, Spinner } from '@/components/ui';
import { apiFetch } from '@/lib/apiClient';
import { formatBDT, formatRelative } from '@/lib/format';
import type { ChatThread } from '@/types/api';

function ChatsInbox() {
  const query = useQuery<ChatThread[]>({
    queryKey: ['chats'],
    queryFn: async () => (await apiFetch<{ threads: ChatThread[] }>('/chats')).threads,
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('bk_chat_last_seen', String(Date.now()));
    }
  }, [query.data]);

  const threads = query.data ?? [];

  return (
    <div>
      <PendingSaleBanner />
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-10 md:px-6">
        <h1 className="text-3xl font-extrabold text-ink-900">Chats</h1>
        {query.isLoading ? (
          <div className="flex justify-center py-12"><Spinner className="h-7 w-7" /></div>
        ) : threads.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="h-8 w-8" />}
            title="No conversations yet"
            description="Open any verified listing and tap 'Chat with Seller' to start messaging."
            action={<Button href="/search">Browse Listings</Button>}
          />
        ) : (
          <div className="space-y-3">
            {threads.map((t) => (
              <Link key={t._id} href={`/chats/${t._id}`} className="block">
                <Card className="flex items-center justify-between gap-4 p-4 hover:border-brand-500 hover:shadow-[var(--shadow-card-hover)]">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-ink-900">{t.listing_snapshot.title}</p>
                    <p className="mt-0.5 text-sm font-extrabold text-brand-700">{formatBDT(t.listing_snapshot.price_bdt)}</p>
                    <p className="text-xs text-ink-500">Updated {formatRelative(t.last_message_at)}</p>
                  </div>
                  <Badge variant={t.effectiveStatus === 'ACTIVE' ? 'verified' : 'neutral'}>
                    {t.effectiveStatus}
                  </Badge>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ChatsPage() {
  return (
    <RequireAuth>
      <ChatsInbox />
    </RequireAuth>
  );
}
