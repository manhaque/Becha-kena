import Link from 'next/link';
import { MessageSquare, ShieldCheck, Shield, Zap } from 'lucide-react';

export function Footer() {
  return (
    <footer className="mt-auto bg-brand-950 pb-20 pt-12 text-brand-100/80 md:pb-10">
      <div className="mx-auto max-w-[1200px] px-4 md:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2 space-y-3">
            <Link href="/" className="inline-flex items-center gap-2 text-white">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-accent-400 text-brand-950">
                <Zap className="h-4 w-4 fill-current" />
              </span>
              <span className="text-lg font-extrabold">Becha-Kena</span>
            </Link>
            <p className="max-w-xs text-sm text-brand-100/70">
              Bangladesh&apos;s verified-only peer-to-peer electronics marketplace. Buy and sell smartphones, laptops, and electronics safely.
            </p>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-bold text-white">Marketplace</h4>
            <ul className="space-y-2 text-sm">
              <li><Link href="/search?category=SMARTPHONES" className="hover:text-white">Smartphones</Link></li>
              <li><Link href="/search?category=LAPTOPS" className="hover:text-white">Laptops</Link></li>
              <li><Link href="/search?category=ELECTRONICS" className="hover:text-white">Electronics</Link></li>
              <li><Link href="/search?sort=newest" className="hover:text-white">Just Listed</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-bold text-white">Help</h4>
            <ul className="space-y-2 text-sm">
              <li><Link href="/safety" className="hover:text-white">Safety Tips</Link></li>
              <li><Link href="/how-it-works" className="hover:text-white">How It Works</Link></li>
              <li><Link href="/kyc" className="hover:text-white">NID Verification</Link></li>
              <li><Link href="/appeals" className="hover:text-white">Appeals</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-bold text-white">Legal</h4>
            <ul className="space-y-2 text-sm">
              <li><Link href="/terms" className="hover:text-white">Terms of Service</Link></li>
              <li><Link href="/privacy" className="hover:text-white">Privacy Policy</Link></li>
              <li><Link href="/faq" className="hover:text-white">FAQ</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs">
          <div className="flex flex-wrap gap-6 text-brand-100/90">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-accent-400" /> NID Verified Sellers</span>
            <span className="inline-flex items-center gap-1.5"><MessageSquare className="h-4 w-4 text-accent-400" /> Real-Time Chat</span>
            <span className="inline-flex items-center gap-1.5"><Shield className="h-4 w-4 text-accent-400" /> Report &amp; Safety Team</span>
          </div>
          <p className="text-brand-100/60">© {new Date().getFullYear()} Becha-Kena. Verified Sellers. Honest Prices.</p>
        </div>
      </div>
    </footer>
  );
}
