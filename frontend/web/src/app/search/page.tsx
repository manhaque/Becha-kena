import Link from 'next/link';
import { ListingCard } from '@/components/listing/ListingCard';
import { SearchFilters } from '@/components/listing/SearchFilters';
import { Button, EmptyState } from '@/components/ui';
import { API_BASE_URL } from '@/lib/apiClient';
import type { ListingItem, LocationItem } from '@/types/api';

interface SearchPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function str(v: string | string[] | undefined): string {
  return typeof v === 'string' ? v : '';
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const key of ['q', 'category', 'condition', 'city', 'area', 'minPrice', 'maxPrice', 'sort', 'page']) {
    const val = str(sp[key]);
    if (val) qs.set(key, val);
  }
  qs.set('limit', '24');

  const [listingsRes, locRes] = await Promise.all([
    fetch(`${API_BASE_URL}/listings?${qs.toString()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    fetch(`${API_BASE_URL}/locations`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);

  const items = (listingsRes?.items ?? []) as ListingItem[];
  const total = Number(listingsRes?.total ?? 0);
  const page = Number(listingsRes?.page ?? 1);
  const locations = (locRes?.locations ?? []) as LocationItem[];

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">
            {str(sp.q) ? `Results for "${str(sp.q)}"` : 'Browse Electronics'}
          </h1>
          <p className="text-sm text-ink-500">{total} verified listing{total === 1 ? '' : 's'} found</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <SearchFilters locations={locations} />

        <div className="space-y-6">
          {items.length === 0 ? (
            <EmptyState
              title="No matching listings"
              description="Try adjusting your filters or post your own electronics ad."
              action={<Button href="/sell">Post an Ad</Button>}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => (
                <ListingCard key={item._id} listing={item} />
              ))}
            </div>
          )}

          {total > 24 && (
            <div className="flex justify-center gap-3 pt-4 text-sm font-semibold">
              {page > 1 && (
                <Link href={`/search?${new URLSearchParams({ ...Object.fromEntries(qs), page: String(page - 1) }).toString()}`} className="rounded-full border bg-white px-4 py-1.5">
                  ← Prev
                </Link>
              )}
              <span className="px-2 py-1.5 text-ink-500">Page {page}</span>
              {page * 24 < total && (
                <Link href={`/search?${new URLSearchParams({ ...Object.fromEntries(qs), page: String(page + 1) }).toString()}`} className="rounded-full border bg-white px-4 py-1.5">
                  Next →
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
