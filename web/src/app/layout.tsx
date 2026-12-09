import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Becha-Kena | Verified Electronics Marketplace Bangladesh',
  description: 'Buy and sell verified smartphones, laptops, and electronics in Bangladesh.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 font-sans">
        <header className="border-b bg-white px-6 py-4 flex items-center justify-between">
          <Link href="/" className="text-xl font-bold text-emerald-700">
            Becha-Kena
          </Link>
          <nav className="flex gap-4 text-sm font-medium">
            <Link href="/kyc">KYC</Link>
            <Link href="/sell">Post Ad</Link>
            <Link href="/chats">Chats</Link>
            <Link href="/billing">Billing</Link>
            <Link href="/login">Login</Link>
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
