import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Becha-Kena Admin Portal',
  description: 'Internal operations portal for KYC review, moderation, and governance.',
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-100 text-slate-900">
        <header className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
          <span className="font-bold">Becha-Kena Admin</span>
          <nav className="flex gap-4 text-sm">
            <Link href="/kyc-queue">KYC Queue</Link>
            <Link href="/moderation">Moderation</Link>
            <Link href="/login">Login</Link>
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
