'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { adminFetch } from '@/lib/adminApi';

export default function AdminDashboardPage() {
  const [stats, setStats] = useState({ kyc: 0, disputes: 0, cases: 0, bans: 0, appeals: 0, signals: 0 });
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      adminFetch<{ queue: unknown[] }>('/admin/kyc/queue').then((r) => r.queue.length),
      adminFetch<{ disputes: unknown[] }>('/admin/kyc/disputes').then((r) => r.disputes.length),
      adminFetch<{ cases: unknown[] }>('/admin/moderation/cases').then((r) => r.cases.length),
      adminFetch<{ proposals: unknown[] }>('/admin/enforcement/ban-proposals').then((r) => r.proposals.length),
      adminFetch<{ appeals: unknown[] }>('/admin/appeals').then((r) => r.appeals.length),
      adminFetch<{ signals: unknown[] }>('/admin/fraud-signals').then((r) => r.signals.length),
    ])
      .then(([kyc, disputes, cases, bans, appeals, signals]) => setStats({ kyc, disputes, cases, bans, appeals, signals }))
      .catch(() => setError('Sign in with your 2FA admin account to load live queue counters.'));
  }, []);

  const cards = [
    { href: '/kyc-queue', label: 'KYC Fallback Queue', value: stats.kyc },
    { href: '/kyc-disputes', label: 'NID Disputes', value: stats.disputes },
    { href: '/moderation', label: 'Moderation Cases', value: stats.cases },
    { href: '/bans', label: 'Pending Ban Proposals', value: stats.bans },
    { href: '/appeals', label: 'Open Appeals', value: stats.appeals },
    { href: '/fraud-signals', label: 'Fraud Signals', value: stats.signals },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-brand-950">Operations Dashboard</h1>
      {error && (
        <div className="rounded-xl border border-brand-700/20 bg-brand-100 p-4 text-sm text-brand-950">
          {error} <Link href="/login" className="font-bold underline">Go to Login →</Link>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <Link key={c.href} href={c.href} className="rounded-2xl bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <p className="text-xs font-bold uppercase text-ink-500">{c.label}</p>
            <p className="mt-2 text-3xl font-extrabold text-brand-700">{c.value}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
