'use client';

import Link from 'next/link';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { useSession } from '@/features/auth/useSession';

export function GlobalBanners() {
  const { user, isRestricted, isVerified } = useSession();
  if (!user) return null;

  if (isRestricted) {
    return (
      <div className="bg-danger-500 text-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs font-semibold md:px-6">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4" />
            Your account is {user.status === 'BANNED' ? 'permanently banned' : 'currently suspended'}
            {user.suspended_until ? ` until ${new Date(user.suspended_until).toLocaleDateString('en-BD')}` : ''}.
          </span>
          <Link href="/appeals" className="underline hover:no-underline">
            Submit or view appeal →
          </Link>
        </div>
      </div>
    );
  }

  if (!isVerified) {
    return (
      <div className="bg-brand-100 text-brand-950">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs font-semibold md:px-6">
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 text-brand-700" />
            Verify your NID with Porichoy to post ads and chat with sellers.
          </span>
          <Link href="/kyc" className="text-brand-700 underline hover:no-underline">
            Verify My NID →
          </Link>
        </div>
      </div>
    );
  }

  return null;
}
