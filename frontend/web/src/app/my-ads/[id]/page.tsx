'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { Badge, Button, Card, EmptyState, Spinner } from '@/components/ui';
import { apiFetch } from '@/lib/apiClient';
import { formatBDT } from '@/lib/format';
import type { ListingItem } from '@/types/api';

function MyAdDetail() {
  const { id } = useParams<{ id: string }>();

  const query = useQuery<ListingItem>({
    queryKey: ['listings', 'mine', id],
    queryFn: async () => (await apiFetch<{ listing: ListingItem }>(`/listings/mine/${id}`)).listing,
    enabled: Boolean(id),
  });

  if (query.isLoading) return <div className="flex justify-center py-20"><Spinner className="h-8 w-8" /></div>;
  if (!query.data) return <div className="mx-auto max-w-xl px-4 py-12"><EmptyState title="Listing not found" action={<Button href="/my-ads">Back to My Ads</Button>} /></div>;

  const listing = query.data;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div className="flex items-center justify-between gap-2">
        <Button href="/my-ads" variant="ghost" size="sm">← Back to My Ads</Button>
        <Badge variant="status">{listing.status}</Badge>
      </div>
      <Card className="space-y-4">
        <h1 className="text-2xl font-extrabold text-ink-900">{listing.title}</h1>
        <p className="text-2xl font-extrabold text-brand-700">{formatBDT(listing.price_bdt)}</p>
        <p className="text-sm text-ink-700 whitespace-pre-line">{listing.description}</p>
        <p className="text-xs text-ink-500">Location: {listing.area}, {listing.city}</p>
        {listing.status === 'ACTIVE' && (
          <Button href={`/listings/${listing._id}`} variant="accent" size="sm">View Public Page</Button>
        )}
      </Card>
    </div>
  );
}

export default function MyAdDetailPage() {
  return (
    <RequireAuth>
      <MyAdDetail />
    </RequireAuth>
  );
}
