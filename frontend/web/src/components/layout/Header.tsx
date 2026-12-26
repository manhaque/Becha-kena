'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  Heart,
  Home,
  LayoutList,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  User,
  Zap,
} from 'lucide-react';
import { Avatar, Button, Drawer, DropdownMenu } from '@/components/ui';
import { useSession } from '@/features/auth/useSession';
import { apiFetch } from '@/lib/apiClient';
import { CATEGORIES } from '@/lib/constants';
import type { ChatThread } from '@/types/api';

export function Header() {
  const router = useRouter();
  const { user, logout } = useSession();
  const [query, setQuery] = useState('');
  const [savedCount, setSavedCount] = useState(0);
  const [hasUnreadChat, setHasUnreadChat] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('bk_saved_listings');
      if (raw) setSavedCount((JSON.parse(raw) as string[]).length);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setHasUnreadChat(false);
      return;
    }
    apiFetch<{ threads: ChatThread[] }>('/chats')
      .then((res) => {
        const lastSeen = Number(localStorage.getItem('bk_chat_last_seen') ?? '0');
        const unread = res.threads.some((t) => new Date(t.last_message_at).getTime() > lastSeen);
        setHasUnreadChat(unread);
      })
      .catch(() => {});
  }, [user]);

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
  }

  async function handleLogout() {
    await logout();
    router.push('/');
  }

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-brand-950 text-white shadow-md">
        {/* Top Row */}
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-3 md:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-400 text-brand-950">
              <Zap className="h-5 w-5 fill-current" aria-hidden="true" />
            </span>
            <span className="leading-tight">
              <span className="block text-lg font-extrabold tracking-tight text-white">Becha-Kena</span>
              <span className="hidden text-[10px] font-medium text-brand-100/75 sm:block">
                Verified Electronics Marketplace
              </span>
            </span>
          </Link>

          <form onSubmit={handleSearch} className="hidden max-w-xl flex-1 md:flex" role="search">
            <div className="relative w-full">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search smartphones, laptops, electronics..."
                className="w-full rounded-full bg-white py-2.5 pl-4 pr-11 text-sm text-ink-900 placeholder:text-ink-500 focus:outline-none focus:ring-2 focus:ring-accent-400"
              />
              <button
                type="submit"
                aria-label="Search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-2 text-brand-700 hover:bg-brand-100"
              >
                <Search className="h-4 w-4" />
              </button>
            </div>
          </form>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/saved"
              aria-label="Saved listings"
              className="relative hidden rounded-full p-2 text-brand-100 hover:bg-white/10 sm:inline-flex"
            >
              <Heart className="h-5 w-5" />
              {savedCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-400 px-1 text-[10px] font-bold text-brand-950">
                  {savedCount}
                </span>
              )}
            </Link>

            <Link
              href="/chats"
              aria-label="Chats"
              className="relative hidden rounded-full p-2 text-brand-100 hover:bg-white/10 sm:inline-flex"
            >
              <MessageSquare className="h-5 w-5" />
              {hasUnreadChat && (
                <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-accent-400 ring-2 ring-brand-950" />
              )}
            </Link>

            {user ? (
              <DropdownMenu
                trigger={
                  <span className="inline-flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-sm font-semibold hover:bg-white/20">
                    <Avatar name={user.display_name} size="sm" />
                    <span className="hidden max-w-[110px] truncate sm:inline">{user.display_name}</span>
                    <ChevronDown className="h-4 w-4 opacity-80" />
                  </span>
                }
              >
                <div className="border-b border-ink-300/60 px-4 py-2 text-xs text-ink-500">
                  <p className="font-bold text-ink-900">{user.display_name}</p>
                  <p>{user.status === 'VERIFIED' ? 'NID Verified' : user.status}</p>
                </div>
                <Link href="/my-ads" className="flex items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-brand-100/60">
                  <LayoutList className="h-4 w-4" /> My Ads
                </Link>
                <Link href="/chats" className="flex items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-brand-100/60">
                  <MessageSquare className="h-4 w-4" /> Chats
                </Link>
                <Link href="/billing" className="flex items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-brand-100/60">
                  <Receipt className="h-4 w-4" /> Billing
                </Link>
                <Link href="/kyc" className="flex items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-brand-100/60">
                  <ShieldCheck className="h-4 w-4" /> Verification
                </Link>
                <Link href="/settings" className="flex items-center gap-2 px-4 py-2 text-sm text-ink-700 hover:bg-brand-100/60">
                  <Settings className="h-4 w-4" /> Settings
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-danger-500 hover:bg-danger-100/60"
                >
                  <LogOut className="h-4 w-4" /> Logout
                </button>
              </DropdownMenu>
            ) : (
              <Button href="/login" size="sm" variant="primary">
                Sign In
              </Button>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="rounded-full p-2 text-white hover:bg-white/10 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* SubNav Row */}
        <div className="hidden border-t border-white/10 md:block">
          <div className="mx-auto flex max-w-[1200px] items-center justify-between px-4 py-2 text-sm md:px-6">
            <nav className="flex items-center gap-6">
              <DropdownMenu
                align="left"
                trigger={
                  <span className="inline-flex items-center gap-1.5 font-semibold text-white hover:text-accent-400">
                    <Menu className="h-4 w-4" /> Categories
                  </span>
                }
              >
                <Link href="/search" className="block px-4 py-2 text-sm font-semibold text-ink-900 hover:bg-brand-100/60">
                  All Electronics
                </Link>
                {CATEGORIES.map((c) => (
                  <Link
                    key={c.value}
                    href={`/search?category=${c.value}`}
                    className="block px-4 py-2 text-sm text-ink-700 hover:bg-brand-100/60"
                  >
                    {c.label}
                  </Link>
                ))}
              </DropdownMenu>
              <Link href="/search?category=SMARTPHONES" className="text-brand-100/90 hover:text-white">Smartphones</Link>
              <Link href="/search?category=LAPTOPS" className="text-brand-100/90 hover:text-white">Laptops</Link>
              <Link href="/search?category=ELECTRONICS" className="text-brand-100/90 hover:text-white">Electronics</Link>
              <Link href="/search?sort=newest" className="text-brand-100/90 hover:text-white">Just Listed</Link>
              <Link href="/safety" className="text-brand-100/90 hover:text-white">Safety Tips</Link>
            </nav>

            <Button href="/sell" variant="outline-accent" size="sm">
              <Plus className="h-4 w-4" /> Post Ad
            </Button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Becha-Kena">
        <form onSubmit={(e) => { handleSearch(e); setDrawerOpen(false); }} className="mb-4">
          <div className="flex gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search electronics..."
              className="flex-1 rounded-xl border border-ink-300 px-3 py-2 text-sm"
            />
            <Button type="submit" size="sm">Go</Button>
          </div>
        </form>
        <nav className="flex flex-col gap-1 text-sm font-medium text-ink-900" onClick={() => setDrawerOpen(false)}>
          <Link href="/" className="rounded-lg px-3 py-2 hover:bg-brand-100/50">Home</Link>
          {CATEGORIES.map((c) => (
            <Link key={c.value} href={`/search?category=${c.value}`} className="rounded-lg px-3 py-2 hover:bg-brand-100/50">
              {c.label}
            </Link>
          ))}
          <Link href="/sell" className="rounded-lg px-3 py-2 font-bold text-brand-700 hover:bg-brand-100/50">+ Post Ad</Link>
          <Link href="/kyc" className="rounded-lg px-3 py-2 hover:bg-brand-100/50">NID Verification</Link>
          <Link href="/chats" className="rounded-lg px-3 py-2 hover:bg-brand-100/50">Chats</Link>
          <Link href="/billing" className="rounded-lg px-3 py-2 hover:bg-brand-100/50">Billing</Link>
          <Link href="/safety" className="rounded-lg px-3 py-2 hover:bg-brand-100/50">Safety Tips</Link>
        </nav>
      </Drawer>

      {/* Mobile Bottom Sticky Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-ink-300 bg-white py-2 shadow-lg md:hidden"
      >
        <Link href="/" className="flex flex-col items-center text-[11px] font-medium text-ink-700">
          <Home className="h-5 w-5" /> Home
        </Link>
        <Link href="/search" className="flex flex-col items-center text-[11px] font-medium text-ink-700">
          <Search className="h-5 w-5" /> Search
        </Link>
        <Link
          href="/sell"
          aria-label="Post Ad"
          className="-mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-accent-400 text-brand-950 shadow-md ring-4 ring-white"
        >
          <Plus className="h-6 w-6" />
        </Link>
        <Link href="/chats" className="flex flex-col items-center text-[11px] font-medium text-ink-700">
          <MessageSquare className="h-5 w-5" /> Chats
        </Link>
        <Link href={user ? '/settings' : '/login'} className="flex flex-col items-center text-[11px] font-medium text-ink-700">
          <User className="h-5 w-5" /> {user ? 'Account' : 'Sign In'}
        </Link>
      </nav>
    </>
  );
}
