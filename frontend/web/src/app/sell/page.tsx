'use client';

import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Laptop, Headphones, Smartphone } from 'lucide-react';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { Button, Card, Checkbox, FileDrop, Input, Select, Textarea, useToast } from '@/components/ui';
import { useSession } from '@/features/auth/useSession';
import { apiFetch } from '@/lib/apiClient';
import { CATEGORIES, CONDITIONS, MAX_ACTIVE_LISTINGS, MAX_PHOTO_MB, MAX_PHOTOS, MIN_PHOTOS, type CategoryValue, type ConditionValue } from '@/lib/constants';
import { mapApiError } from '@/lib/errors';
import type { LocationItem, SellerInvoice } from '@/types/api';

const CAT_ICONS = {
  SMARTPHONES: Smartphone,
  LAPTOPS: Laptop,
  ELECTRONICS: Headphones,
};

function SellWizard() {
  const router = useRouter();
  const { user, isVerified, isRestricted, refresh } = useSession();
  const { toast } = useToast();

  const [category, setCategory] = useState<CategoryValue>('SMARTPHONES');
  const [condition, setCondition] = useState<ConditionValue>('LIKE_NEW');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priceBdt, setPriceBdt] = useState('');
  const [negotiable, setNegotiable] = useState(true);
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [imei, setImei] = useState('');
  const [city, setCity] = useState(user?.default_city ?? 'Dhaka');
  const [area, setArea] = useState(user?.default_area ?? 'Dhanmondi');
  const [photos, setPhotos] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const locQuery = useQuery<LocationItem[]>({
    queryKey: ['locations'],
    queryFn: async () => (await apiFetch<{ locations: LocationItem[] }>('/locations')).locations,
  });

  const invoicesQuery = useQuery<SellerInvoice[]>({
    queryKey: ['seller', 'invoices'],
    queryFn: async () => (await apiFetch<{ invoices: SellerInvoice[] }>('/seller/invoices')).invoices,
    enabled: Boolean(user),
  });

  const overdue = (invoicesQuery.data ?? []).some((i) => i.status === 'OVERDUE');
  const slotFull = (user?.active_slot_count ?? 0) >= MAX_ACTIVE_LISTINGS;

  if (!isVerified) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <Card className="space-y-4 text-center">
          <h1 className="text-xl font-extrabold">Verify your NID to post ads</h1>
          <p className="text-sm text-ink-500">All sellers on Becha-Kena are verified via Porichoy e-KYC.</p>
          <Button href="/kyc">Verify My NID</Button>
        </Card>
      </div>
    );
  }

  if (isRestricted || overdue || slotFull) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <Card className="space-y-4 text-center">
          <h1 className="text-xl font-extrabold">
            {overdue ? 'Pay overdue fee to post' : slotFull ? '5/5 active listing slots used' : 'Account restricted'}
          </h1>
          <p className="text-sm text-ink-500">
            {overdue
              ? 'You have an overdue seller flat-fee invoice. Settle it on Billing to post new listings.'
              : slotFull
                ? 'Mark an existing ad sold or delete one from My Ads to free up a slot.'
                : 'Your account is currently restricted from posting ads.'}
          </p>
          <Button href={overdue ? '/billing' : slotFull ? '/my-ads' : '/appeals'}>
            {overdue ? 'Go to Billing' : slotFull ? 'Manage My Ads' : 'Go to Appeals'}
          </Button>
        </Card>
      </div>
    );
  }

  const locations = locQuery.data ?? [];
  const cities = Array.from(new Set(locations.map((l) => l.city)));
  const areas = locations.filter((l) => !city || l.city === city).map((l) => l.area);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (photos.length < MIN_PHOTOS) {
      setError(`Please upload between ${MIN_PHOTOS} and ${MAX_PHOTOS} photos.`);
      return;
    }

    const fd = new FormData();
    fd.append('category', category);
    fd.append('condition', condition);
    fd.append('title', title.trim());
    fd.append('description', description.trim());
    fd.append('price_bdt', priceBdt);
    fd.append('negotiable', String(negotiable));
    fd.append('city', city);
    fd.append('area', area);
    if (category === 'SMARTPHONES' && imei.trim()) fd.append('imei', imei.trim());
    fd.append('specs', JSON.stringify({ ...(brand ? { brand } : {}), ...(model ? { model } : {}) }));
    photos.slice(0, MAX_PHOTOS).forEach((f) => fd.append('photos', f));

    setLoading(true);
    try {
      const res = await apiFetch<{ listing: { _id: string } }>('/listings', {
        method: 'POST',
        idempotent: true,
        body: fd,
      });
      await refresh();
      toast({ title: 'Ad submitted!', description: 'It is now being checked and will go live shortly.', tone: 'success' });
      router.push(`/my-ads/${res.listing._id}`);
    } catch (err) {
      setError(mapApiError(err).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl font-extrabold text-ink-900">Post Electronics Ad</h1>
          <p className="text-sm text-ink-500">Uploads go directly to our secure API with automatic EXIF/GPS stripping.</p>
        </div>
        <span className="rounded-full bg-brand-100 px-3.5 py-1.5 text-xs font-bold text-brand-700">
          {user?.active_slot_count ?? 0} of {MAX_ACTIVE_LISTINGS} active slots used
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="space-y-4">
          <h2 className="text-base font-bold text-ink-900">1. Category &amp; Condition</h2>
          <div className="grid grid-cols-3 gap-3">
            {CATEGORIES.map((c) => {
              const Icon = CAT_ICONS[c.value];
              const active = category === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategory(c.value)}
                  className={`flex flex-col items-center gap-2 rounded-2xl border-2 p-4 text-sm font-bold transition-colors ${
                    active ? 'border-brand-700 bg-brand-100 text-brand-950' : 'border-ink-300/60 bg-white text-ink-700'
                  }`}
                >
                  <Icon className="h-6 w-6" />
                  {c.label}
                </button>
              );
            })}
          </div>
          <Select value={condition} onChange={(e) => setCondition(e.target.value as ConditionValue)}>
            {CONDITIONS.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </Select>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-bold text-ink-900">2. Details &amp; Pricing</h2>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (10–80 characters, e.g. iPhone 14 Pro 256GB)" minLength={10} maxLength={80} required />
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe condition, battery health, box/charger, defects (20–1500 chars)" minLength={20} maxLength={1500} required />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input type="number" min={100} max={5000000} value={priceBdt} onChange={(e) => setPriceBdt(e.target.value)} placeholder="Price in BDT (৳)" required />
            <label className="flex items-center gap-2 rounded-xl border border-ink-300 bg-cream-50 px-3.5 text-sm font-medium">
              <Checkbox checked={negotiable} onChange={(e) => setNegotiable(e.target.checked)} /> Price negotiable
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Brand (optional, e.g. Apple)" />
            <Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="Model (optional, e.g. iPhone 14 Pro)" />
          </div>
          {category === 'SMARTPHONES' && (
            <Input value={imei} onChange={(e) => setImei(e.target.value)} placeholder="Optional 15-digit IMEI (hashed; only last 4 shown)" />
          )}
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-bold text-ink-900">3. Photos (2–6 images, first is cover)</h2>
          <FileDrop files={photos} onChange={setPhotos} maxFiles={MAX_PHOTOS} maxSizeMb={MAX_PHOTO_MB} />
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-bold text-ink-900">4. Location</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {cities.length > 0 ? (
              <Select value={city} onChange={(e) => { setCity(e.target.value); setArea(''); }}>
                {cities.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            ) : (
              <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" required />
            )}
            {areas.length > 0 ? (
              <Select value={area} onChange={(e) => setArea(e.target.value)} required>
                <option value="">Select Area</option>
                {Array.from(new Set(areas)).map((a) => <option key={a} value={a}>{a}</option>)}
              </Select>
            ) : (
              <Input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Area" required />
            )}
          </div>
        </Card>

        {error && <p className="rounded-xl bg-danger-100 px-4 py-2.5 text-sm font-semibold text-danger-500">{error}</p>}
        <Button type="submit" size="lg" loading={loading} className="w-full">
          Publish Ad
        </Button>
      </form>
    </div>
  );
}

export default function SellPage() {
  return (
    <RequireAuth>
      <SellWizard />
    </RequireAuth>
  );
}
