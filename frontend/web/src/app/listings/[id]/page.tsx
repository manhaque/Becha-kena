import type { Metadata } from 'next';
import Link from 'next/link';
import { MapPin, ShieldCheck, Smartphone } from 'lucide-react';
import { ListingCard } from '@/components/listing/ListingCard';
import { ListingDetailActions } from '@/components/listing/ListingDetailActions';
import { Avatar, Badge, Button, Card, EmptyState, Section } from '@/components/ui';
import { API_BASE_URL } from '@/lib/apiClient';
import { categoryLabel, conditionLabel, formatBDT, formatRelative } from '@/lib/format';
import type { ListingItem, PublicUserProfile } from '@/types/api';

async function getListing(id: string): Promise<ListingItem | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/listings/${id}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { listing: ListingItem };
    return data.listing;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const listing = await getListing(id);
  if (!listing) return { title: 'Listing Unavailable | Becha-Kena' };
  return {
    title: `${listing.title} — ${formatBDT(listing.price_bdt)} | Becha-Kena`,
    description: listing.description.slice(0, 150),
  };
}

export default async function ListingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = await getListing(id);

  if (!listing) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <EmptyState
          title="This ad is no longer available"
          description="It may have been sold, expired, or removed by the seller."
          action={<Button href="/search">Browse Active Listings</Button>}
        />
      </div>
    );
  }

  const sellerId = typeof listing.seller_id === 'string' ? listing.seller_id : listing.seller_id._id;
  const [sellerProfile, relatedRes] = await Promise.all([
    fetch(`${API_BASE_URL}/users/${sellerId}/public`, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<PublicUserProfile>) : null))
      .catch(() => null),
    fetch(`${API_BASE_URL}/listings?category=${listing.category}&limit=6`, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<{ items: ListingItem[] }>) : null))
      .catch(() => null),
  ]);

  const related = (relatedRes?.items ?? []).filter((item) => item._id !== listing._id).slice(0, 4);
  const specEntries = Object.entries(listing.specs ?? {});

  return (
    <div className="mx-auto max-w-[1200px] space-y-10 px-4 py-8 md:px-6">
      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        {/* Gallery */}
        <div className="space-y-3">
          <div className="aspect-[4/3] overflow-hidden rounded-3xl bg-white shadow-[var(--shadow-card)]">
            {listing.photos[0]?.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={listing.photos[0].url} alt={listing.title} className="h-full w-full object-contain" />
            ) : (
              <div className="flex h-full items-center justify-center text-brand-700/30">
                <Smartphone className="h-20 w-20" />
              </div>
            )}
          </div>
          {listing.photos.length > 1 && (
            <div className="grid grid-cols-5 gap-2">
              {listing.photos.map((p, idx) => (
                <div key={p.r2_key} className="aspect-square overflow-hidden rounded-xl border bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.thumb_url || p.url} alt={`${listing.title} photo ${idx + 1}`} className="h-full w-full object-cover" />
                </div>
              ))}
            </div>
          )}

          <Card>
            <h2 className="mb-2 text-base font-bold text-ink-900">Description</h2>
            <p className="whitespace-pre-line text-sm text-ink-700">{listing.description}</p>
          </Card>
        </div>

        {/* Details & Actions */}
        <div className="space-y-4">
          <Card className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="condition">{conditionLabel(listing.condition)}</Badge>
              <Badge variant="status">{categoryLabel(listing.category)}</Badge>
              {listing.negotiable && <Badge variant="negotiable">Negotiable</Badge>}
            </div>

            <h1 className="text-2xl font-extrabold text-ink-900">{listing.title}</h1>
            <p className="text-3xl font-extrabold text-brand-700">{formatBDT(listing.price_bdt)}</p>

            <div className="flex flex-wrap items-center gap-4 text-xs text-ink-500">
              <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" /> {listing.area}, {listing.city}</span>
              <span>Posted {formatRelative(listing.published_at ?? listing.created_at)}</span>
            </div>

            {specEntries.length > 0 && (
              <dl className="grid grid-cols-2 gap-2 rounded-xl bg-cream-50 p-3 text-xs">
                {specEntries.map(([k, v]) => (
                  <div key={k}>
                    <dt className="font-semibold uppercase text-ink-500">{k.replace(/_/g, ' ')}</dt>
                    <dd className="font-bold text-ink-900">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            )}

            <ListingDetailActions listingId={listing._id} sellerId={sellerId} />
          </Card>

          <Card className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Avatar name={sellerProfile?.display_name ?? 'Seller'} size="lg" />
              <div>
                <p className="font-bold text-ink-900">{sellerProfile?.display_name ?? 'Verified Seller'}</p>
                {sellerProfile?.is_verified && (
                  <p className="inline-flex items-center gap-1 text-xs font-semibold text-success-600">
                    <ShieldCheck className="h-3.5 w-3.5" /> NID Verified ({sellerProfile.verified_first_name ?? 'Verified'})
                  </p>
                )}
                {sellerProfile?.member_since && (
                  <p className="text-xs text-ink-500">
                    Member since {new Date(sellerProfile.member_since).getFullYear()} • {sellerProfile.active_listings_count} active ads
                  </p>
                )}
              </div>
            </div>
          </Card>

          <Card className="border border-warning-400/50 bg-warning-100/50 p-4 text-xs text-ink-700">
            <p className="font-bold text-ink-900">Safety reminder</p>
            <p className="mt-1">Always meet in a public place, inspect the device thoroughly, and never send advance payment.</p>
            <Link href="/safety" className="mt-1 inline-block font-semibold text-brand-700 underline">Read safety tips</Link>
          </Card>
        </div>
      </div>

      {related.length > 0 && (
        <Section title="More from this category">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <ListingCard key={item._id} listing={item} />
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
