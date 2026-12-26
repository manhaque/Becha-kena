import type { Metadata } from 'next';
import { Hind_Siliguri, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { Footer } from '@/components/layout/Footer';
import { GlobalBanners } from '@/components/layout/GlobalBanners';
import { Header } from '@/components/layout/Header';
import { Providers } from '@/components/layout/Providers';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
});

const hindSiliguri = Hind_Siliguri({
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-hind-siliguri',
});

export const metadata: Metadata = {
  title: 'Becha-Kena | Verified Electronics Marketplace Bangladesh',
  description: 'Buy and sell verified smartphones, laptops, and electronics safely across Bangladesh.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${hindSiliguri.variable}`}>
      <body className="flex min-h-screen flex-col bg-cream-50 font-sans text-ink-900 antialiased">
        <Providers>
          <Header />
          <GlobalBanners />
          <main className="flex-1">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
