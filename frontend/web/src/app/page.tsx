import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Headphones,
  Laptop,
  MapPin,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
} from 'lucide-react';
import { ListingCard } from '@/components/listing/ListingCard';
import { NotifyReplyCard, PendingSaleBanner } from '@/components/listing/HomeClientIslands';
import { Band, Badge, Button, Card, Chip, EmptyState, Section } from '@/components/ui';
import { API_BASE_URL } from '@/lib/apiClient';
import type { ListingItem, LocationItem } from '@/types/api';

async function safeGetJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const [newestRes, phonesRes, laptopsRes, locRes] = await Promise.all([
    safeGetJson<{ items: ListingItem[] }>('/listings?sort=newest&limit=8'),
    safeGetJson<{ items: ListingItem[] }>('/listings?category=SMARTPHONES&limit=6'),
    safeGetJson<{ items: ListingItem[] }>('/listings?category=LAPTOPS&maxPrice=50000&limit=4'),
    safeGetJson<{ locations: LocationItem[] }>('/locations'),
  ]);

  const newest = newestRes?.items ?? [];
  const phones = phonesRes?.items ?? [];
  const budgetLaptops = laptopsRes?.items ?? [];
  const cities = Array.from(new Set((locRes?.locations ?? []).map((l) => l.city))).slice(0, 8);

  return (
    <div>
      <PendingSaleBanner />

      {/* HERO (cream background, lime highlight, floating condition cards) */}
      <Band tone="cream" className="overflow-hidden py-10 md:py-16">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div className="space-y-5">
            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-brand-950 sm:text-5xl lg:text-[56px]">
              Verified Sellers.
              <br />
              <span className="inline-block rounded-xl bg-accent-400 px-3 py-0.5 text-brand-950">Honest</span> Prices.
            </h1>
            <p className="max-w-lg text-base text-ink-700 md:text-lg">
              Buy &amp; sell used smartphones, laptops, and electronics safely across Bangladesh.
            </p>
            <div className="flex flex-wrap gap-2">
              <Chip icon={<ShieldCheck className="h-3.5 w-3.5" />}>100% NID Verified</Chip>
              <Chip icon={<MessageSquare className="h-3.5 w-3.5" />}>Real-Time Chat</Chip>
              <Chip icon={<Tag className="h-3.5 w-3.5" />}>Free to List</Chip>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button href="/search" size="lg" variant="primary">
                Browse Listings <ArrowRight className="h-4 w-4" />
              </Button>
              <Button href="/sell" size="lg" variant="dark">
                Post Your Ad
              </Button>
            </div>
          </div>

          <div className="relative mx-auto grid w-full max-w-md grid-cols-2 gap-4">
            <div className="relative rounded-3xl bg-gradient-to-br from-brand-100 to-white p-6 shadow-[var(--shadow-card-hover)]">
              <Badge variant="condition" className="absolute -left-2 -top-2 -rotate-6">Like New</Badge>
              <Smartphone className="mx-auto h-20 w-20 text-brand-700" strokeWidth={1.5} />
              <p className="mt-3 text-center text-sm font-bold text-ink-900">Smartphones</p>
            </div>
            <div className="relative mt-6 rounded-3xl bg-gradient-to-br from-accent-100 to-white p-6 shadow-[var(--shadow-card-hover)]">
              <Badge variant="verified" className="absolute -right-2 -top-2 rotate-6">Verified</Badge>
              <Laptop className="mx-auto h-20 w-20 text-brand-950" strokeWidth={1.5} />
              <p className="mt-3 text-center text-sm font-bold text-ink-900">Laptops</p>
            </div>
            <div className="relative col-span-2 mx-auto flex w-4/5 items-center justify-center gap-4 rounded-3xl bg-brand-950 p-5 text-white shadow-[var(--shadow-card-hover)]">
              <Headphones className="h-12 w-12 text-accent-400" strokeWidth={1.6} />
              <div>
                <p className="text-sm font-extrabold">Electronics &amp; Gadgets</p>
                <p className="text-xs text-brand-100/75">Direct buyer–seller chat</p>
              </div>
            </div>
          </div>
        </div>
      </Band>

      {/* BROWSE BY CATEGORY + CITIES */}
      <Band tone="cream" className="pt-2">
        <Section
          title="Browse by Category"
          subtitle="Focused strictly on verified electronics"
          action={<Link href="/search" className="text-sm font-bold text-brand-700 hover:underline">View All →</Link>}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { href: '/search?category=SMARTPHONES', label: 'Smartphones', desc: 'iPhones, Samsung, Pixel & more', bg: 'bg-brand-100', Icon: Smartphone },
              { href: '/search?category=LAPTOPS', label: 'Laptops', desc: 'MacBooks, ThinkPads, Gaming', bg: 'bg-accent-100', Icon: Laptop },
              { href: '/search?category=ELECTRONICS', label: 'Electronics', desc: 'Audio, Tablets, Accessories', bg: 'bg-cream-100', Icon: Headphones },
            ].map(({ href, label, desc, bg, Icon }) => (
              <Link
                key={label}
                href={href}
                className={`flex items-center gap-4 rounded-2xl ${bg} p-5 transition-transform hover:-translate-y-0.5 hover:shadow-md`}
              >
                <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white text-brand-700 shadow-sm">
                  <Icon className="h-7 w-7" />
                </span>
                <div>
                  <h3 className="text-base font-extrabold text-ink-900">{label}</h3>
                  <p className="text-xs text-ink-700/80">{desc}</p>
                </div>
              </Link>
            ))}
          </div>

          {cities.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-ink-500">
                <MapPin className="h-3.5 w-3.5" /> Popular Cities:
              </span>
              {cities.map((city) => (
                <Link
                  key={city}
                  href={`/search?city=${encodeURIComponent(city)}`}
                  className="rounded-full border border-ink-300 bg-white px-3 py-1 text-xs font-semibold text-ink-700 hover:border-brand-600 hover:text-brand-700"
                >
                  {city}
                </Link>
              ))}
            </div>
          )}
        </Section>
      </Band>

      {/* JUST LISTED (Purple Band) */}
      <Band tone="purple">
        <Section
          dark
          icon={<Sparkles className="h-6 w-6 text-accent-400" />}
          title="Just Listed"
          subtitle="Fresh verified electronics from across Bangladesh"
          action={<Button href="/search?sort=newest" variant="accent" size="sm">View All →</Button>}
        >
          {newest.length === 0 ? (
            <EmptyState
              className="border-white/25 bg-white/10 text-white"
              title="No active listings yet"
              description="Verify your NID and be the first seller to post electronics!"
              action={<Button href="/sell" variant="accent">Post Your Ad</Button>}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {newest.map((item) => (
                <ListingCard key={item._id} listing={item} />
              ))}
            </div>
          )}
        </Section>
      </Band>

      {/* TWO PROMO BANNERS (Lime + Purple) */}
      <Band tone="cream">
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-3xl bg-accent-400 p-7 text-brand-950 shadow-[var(--shadow-card)]">
            <div className="space-y-3">
              <span className="inline-block rounded-full bg-brand-950 px-3 py-1 text-xs font-bold text-white">Free to List</span>
              <h3 className="text-2xl font-extrabold">Sell in 3 Easy Steps</h3>
              <ol className="space-y-1.5 text-sm font-semibold">
                <li>1. Verify your NID instantly via Porichoy</li>
                <li>2. Post up to 6 sanitized photos per ad</li>
                <li>3. Chat with verified buyers &amp; meet safely</li>
              </ol>
            </div>
            <div className="mt-5">
              <Button href="/sell" variant="dark">Post Your Ad <ArrowRight className="h-4 w-4" /></Button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-3xl bg-gradient-to-br from-brand-700 to-brand-950 p-7 text-white shadow-[var(--shadow-card)]">
            <div className="space-y-3">
              <span className="inline-block rounded-full bg-accent-400 px-3 py-1 text-xs font-bold text-brand-950">Porichoy e-KYC</span>
              <h3 className="text-2xl font-extrabold">Get NID Verified</h3>
              <ul className="space-y-1.5 text-sm text-brand-100">
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-accent-400" /> Verified badge beside your name</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-accent-400" /> Post up to 5 active ads simultaneously</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-accent-400" /> Real-time chat with trusted buyers</li>
              </ul>
            </div>
            <div className="mt-5">
              <Button href="/kyc" variant="accent">Verify My NID <ArrowRight className="h-4 w-4" /></Button>
            </div>
          </div>
        </div>
      </Band>

      {/* LATEST SMARTPHONES */}
      <Band tone="cream" className="pt-0">
        <Section
          title="Latest Smartphones"
          subtitle="Verified sellers, honest BDT pricing"
          action={<Link href="/search?category=SMARTPHONES" className="text-sm font-bold text-brand-700 hover:underline">View All →</Link>}
        >
          {phones.length === 0 ? (
            <EmptyState title="No smartphones listed yet" action={<Button href="/sell" size="sm">Sell a Phone</Button>} />
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
              {phones.map((item) => (
                <ListingCard key={item._id} listing={item} />
              ))}
            </div>
          )}
        </Section>
      </Band>

      {/* LAPTOPS UNDER 50,000 (Dark Band) */}
      <Band tone="dark">
        <Section
          dark
          icon={<Laptop className="h-6 w-6 text-accent-400" />}
          title="Laptops Under ৳50,000"
          subtitle="Great value machines for students and professionals"
          action={<Button href="/search?category=LAPTOPS&maxPrice=50000" variant="accent" size="sm">Browse All →</Button>}
        >
          {budgetLaptops.length === 0 ? (
            <EmptyState
              className="border-white/20 bg-white/5 text-white"
              title="No laptops under ৳50,000 right now"
              action={<Button href="/search?category=LAPTOPS" variant="accent" size="sm">See All Laptops</Button>}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {budgetLaptops.map((item) => (
                <ListingCard key={item._id} listing={item} dark />
              ))}
            </div>
          )}
        </Section>
      </Band>

      {/* STAY SAFE + NOTIFY REPLY */}
      <Band tone="cream">
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <Section title="Stay Safe on Becha-Kena" subtitle="Simple habits for worry-free P2P deals">
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { title: 'Meet in a public place', body: 'Choose busy malls, cafes, or well-lit areas during daytime.' },
                  { title: 'Inspect before you pay', body: 'Check display, battery, ports, and IMEI before handing over cash.' },
                  { title: 'Never send advance payment', body: 'Avoid bKash/Nagad advances before seeing the device in person.' },
                  { title: 'Report suspicious ads', body: 'Flag scam requests instantly so our moderation team can act.' },
                ].map((tip) => (
                  <Card key={tip.title} className="flex gap-3 p-4">
                    <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                    <div>
                      <h4 className="text-sm font-bold text-ink-900">{tip.title}</h4>
                      <p className="mt-0.5 text-xs text-ink-500">{tip.body}</p>
                    </div>
                  </Card>
                ))}
              </div>
            </Section>
          </div>
          <NotifyReplyCard />
        </div>
      </Band>

      {/* HOW IT WORKS STEPPER */}
      <Band tone="cream" className="pt-0">
        <Card className="bg-brand-100/50 p-6 md:p-8">
          <h2 className="mb-6 text-center text-2xl font-extrabold text-brand-950">How Becha-Kena Works</h2>
          <div className="grid gap-4 sm:grid-cols-4">
            {[
              { step: '1', title: 'Verify NID', desc: 'Instant check via Porichoy e-KYC.' },
              { step: '2', title: 'Post or Browse', desc: 'Only verified electronics ads go live.' },
              { step: '3', title: 'Chat Securely', desc: 'Real-time Socket.IO messaging.' },
              { step: '4', title: 'Meet & Mark Sold', desc: 'Trade offline, pay a small flat fee.' },
            ].map((s) => (
              <div key={s.step} className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-extrabold text-white">
                  {s.step}
                </span>
                <div>
                  <h4 className="text-sm font-bold text-ink-900">{s.title}</h4>
                  <p className="text-xs text-ink-500">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </Band>
    </div>
  );
}
