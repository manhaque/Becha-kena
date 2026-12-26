'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Filter, X } from 'lucide-react';
import { Button, Drawer, Input, Select } from '@/components/ui';
import { CATEGORIES, CONDITIONS, SORT_OPTIONS } from '@/lib/constants';
import type { LocationItem } from '@/types/api';

export function SearchFilters({ locations }: { locations: LocationItem[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const [mobileOpen, setMobileOpen] = useState(false);

  const cities = Array.from(new Set(locations.map((l) => l.city)));
  const activeCity = params.get('city') ?? '';
  const areas = locations.filter((l) => !activeCity || l.city === activeCity).map((l) => l.area);

  function updateParam(patch: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in patch)) next.delete('page');
    router.replace(`/search?${next.toString()}`);
  }

  function clearAll() {
    router.replace('/search');
  }

  const formContent = (
    <div className="space-y-4">
      <div>
        <label className="mb-1 block text-xs font-bold text-ink-700">Category</label>
        <Select value={params.get('category') ?? ''} onChange={(e) => updateParam({ category: e.target.value })}>
          <option value="">All Electronics</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </Select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-ink-700">Condition</label>
        <Select value={params.get('condition') ?? ''} onChange={(e) => updateParam({ condition: e.target.value })}>
          <option value="">Any Condition</option>
          {CONDITIONS.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </Select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-ink-700">City</label>
        <Select value={activeCity} onChange={(e) => updateParam({ city: e.target.value, area: '' })}>
          <option value="">All Cities</option>
          {cities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </Select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-ink-700">Area</label>
        <Select value={params.get('area') ?? ''} onChange={(e) => updateParam({ area: e.target.value })}>
          <option value="">All Areas</option>
          {Array.from(new Set(areas)).map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-xs font-bold text-ink-700">Min (৳)</label>
          <Input
            type="number"
            min={0}
            value={params.get('minPrice') ?? ''}
            onChange={(e) => updateParam({ minPrice: e.target.value })}
            placeholder="0"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold text-ink-700">Max (৳)</label>
          <Input
            type="number"
            min={0}
            value={params.get('maxPrice') ?? ''}
            onChange={(e) => updateParam({ maxPrice: e.target.value })}
            placeholder="Any"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-ink-700">Sort</label>
        <Select value={params.get('sort') ?? 'newest'} onChange={(e) => updateParam({ sort: e.target.value })}>
          {SORT_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </Select>
      </div>

      <Button variant="ghost" size="sm" onClick={clearAll} className="w-full">
        <X className="h-4 w-4" /> Clear all filters
      </Button>
    </div>
  );

  return (
    <>
      <div className="lg:hidden">
        <Button variant="dark" size="sm" onClick={() => setMobileOpen(true)}>
          <Filter className="h-4 w-4" /> Filters
        </Button>
        <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} title="Filters" side="bottom">
          {formContent}
        </Drawer>
      </div>

      <aside className="hidden rounded-2xl bg-white p-5 shadow-[var(--shadow-card)] lg:block">
        <h3 className="mb-4 text-sm font-extrabold text-ink-900">Filter Listings</h3>
        {formContent}
      </aside>
    </>
  );
}
