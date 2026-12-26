'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Heart, MapPin, ShieldCheck, Smartphone } from 'lucide-react';
import { Badge } from '@/components/ui';
import { cn } from '@/lib/cn';
import { conditionLabel, formatBDT, formatRelative } from '@/lib/format';
import type { ListingItem } from '@/types/api';

function readSavedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem('bk_saved_listings') ?? '[]') as string[];
  } catch {
    return [];
  }
}

export function ListingCard({ listing, dark = false }: { listing: ListingItem; dark?: boolean }) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSaved(readSavedIds().includes(listing._id));
  }, [listing._id]);

  function toggleSave(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const current = readSavedIds();
    const next = current.includes(listing._id)
      ? current.filter((id) => id !== listing._id)
      : [...current, listing._id];
    localStorage.setItem('bk_saved_listings', JSON.stringify(next));
    setSaved(next.includes(listing._id));
  }

  const thumb = listing.photos?.[0]?.thumb_url || listing.photos?.[0]?.url;
  const sellerObj = typeof listing.seller_id === 'object' ? listing.seller_id : null;
  const isVerifiedSeller = sellerObj?.status === 'VERIFIED' || Boolean(sellerObj?.verified_at);

  return (
    <article
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-2xl transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)]',
        dark ? 'border border-white/10 bg-brand-900 text-white' : 'bg-white text-ink-900 shadow-[var(--shadow-card)]',
      )}
    >
      <Link href={`/listings/${listing._id}`} className="relative block aspect-[4/3] overflow-hidden bg-brand-100/50">
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt={listing.title} className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-brand-700/40">
            <Smartphone className="h-10 w-10" aria-hidden="true" />
          </div>
        )}
        <Badge variant="condition" className="absolute left-2.5 top-2.5">
          {conditionLabel(listing.condition)}
        </Badge>
        <button
          type="button"
          onClick={toggleSave}
          aria-label={saved ? 'Remove from saved' : 'Save listing'}
          className="absolute right-2.5 top-2.5 rounded-full bg-white/90 p-1.5 text-ink-700 shadow-sm hover:text-danger-500"
        >
          <Heart className={cn('h-4 w-4', saved && 'fill-danger-500 text-danger-500')} />
        </button>
      </Link>

      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <Link href={`/listings/${listing._id}`} className={cn('line-clamp-1 text-sm font-bold', dark ? 'text-white' : 'text-ink-900')}>
          {listing.title}
        </Link>

        <div className="flex items-center gap-2">
          <span className={cn('text-lg font-extrabold', dark ? 'text-accent-400' : 'text-brand-700')}>
            {formatBDT(listing.price_bdt)}
          </span>
          {listing.negotiable && <Badge variant="negotiable">Negotiable</Badge>}
        </div>

        <div className={cn('flex items-center justify-between gap-2 text-xs', dark ? 'text-brand-100/75' : 'text-ink-500')}>
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {listing.area}, {listing.city}
          </span>
          <span className="shrink-0">{formatRelative(listing.published_at ?? listing.created_at)}</span>
        </div>

        {isVerifiedSeller && (
          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-success-600">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> NID Verified Seller
          </div>
        )}

        <Link
          href={`/listings/${listing._id}`}
          className={cn(
            'mt-auto block w-full rounded-lg py-2 text-center text-xs font-bold transition-colors',
            dark
              ? 'bg-accent-400 text-brand-950 hover:bg-accent-500'
              : 'bg-brand-700 text-white hover:bg-brand-600',
          )}
        >
          View &amp; Chat
        </Link>
      </div>
    </article>
  );
}
