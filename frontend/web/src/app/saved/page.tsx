'use client';

import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { ListingCard } from '@/components/listing/ListingCard';
import { Button, EmptyState, Spinner } from '@/components/ui';
import { apiFetch } from '@/lib/apiClient';
import type { ListingItem } from '@/types/api';

export default function SavedPage() {
  const [items, setItems] = useState<ListingItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      let ids: string[] = [];
      try {
        ids = JSON.parse(localStorage.getItem('bk_saved_listings') ?? '[]') as string[];
      } catch {
        ids = [];
      }
      const results = await Promise.all(
        ids.map((id) =>
          apiFetch<{ listing: ListingItem }>(`/listings/${id}`)
            .then((r) => r.listing)
            .catch(() => null),
        ),
      );
      if (!active) return;
      const alive = results.filter((l): l is ListingItem => Boolean(l));
      localStorage.setItem('bk_saved_listings', JSON.stringify(alive.map((a) => a._id)));
      setItems(alive);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-10 md:px-6">
      <h1 className="text-3xl font-extrabold text-ink-900">Saved Listings</h1>
      {loading ? (
        <div className="flex justify-center py-12"><Spinner className="h-7 w-7" /></div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Heart className="h-8 w-8" />}
          title="No saved ads yet"
          description="Tap the heart icon on any listing to save it in this browser."
          action={<Button href="/search">Browse Listings</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => <ListingCard key={item._id} listing={item} />)}
        </div>
      )}
    </div>
  );
}
