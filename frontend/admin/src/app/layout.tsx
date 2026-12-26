import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Becha-Kena Admin Portal',
  description: 'Internal operations portal for KYC fallback review, moderation, and governance.',
  robots: { index: false, follow: false },
};

const NAV = [
  { href: '/', label: 'Dashboard' },
  { href: '/kyc-queue', label: 'KYC Fallback Queue' },
  { href: '/kyc-disputes', label: 'NID Disputes' },
  { href: '/moderation', label: 'Moderation Cases' },
  { href: '/bans', label: 'Ban Proposals' },
  { href: '/appeals', label: 'Appeals' },
  { href: '/fee-disputes', label: 'Fee Disputes' },
  { href: '/fraud-signals', label: 'Fraud Signals' },
  { href: '/audit-logs', label: 'Audit Logs (Super)' },
  { href: '/settings', label: 'App Config (Super)' },
  { href: '/legal', label: 'Legal Requests (Super)' },
  { href: '/login', label: 'Admin Login' },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen bg-cream-50 text-ink-900">
        <aside className="hidden w-60 shrink-0 flex-col bg-brand-950 p-5 text-white md:flex">
          <div className="mb-6">
            <span className="text-lg font-extrabold text-white">Becha-Kena</span>
            <span className="block text-[11px] font-semibold text-accent-400">ADMIN PORTAL</span>
          </div>
          <nav className="flex flex-1 flex-col gap-1 text-sm">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="rounded-lg px-3 py-2 text-brand-100/90 hover:bg-white/10 hover:text-white">
                {item.label}
              </Link>
            ))}
          </nav>
        </aside>
        <main className="flex-1 overflow-x-auto p-6 md:p-8">{children}</main>
      </body>
    </html>
  );
}
