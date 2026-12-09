'use client';

import { useState, type FormEvent } from 'react';
import { apiFetch } from '@/lib/apiClient';

export default function SellPage() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'SMARTPHONES' | 'LAPTOPS' | 'ELECTRONICS'>('SMARTPHONES');
  const [condition, setCondition] = useState<'BRAND_NEW' | 'LIKE_NEW' | 'GOOD' | 'FAIR'>('LIKE_NEW');
  const [priceBdt, setPriceBdt] = useState('25000');
  const [city, setCity] = useState('Dhaka');
  const [area, setArea] = useState('Dhanmondi');
  const [imei, setImei] = useState('');
  const [files, setFiles] = useState<FileList | null>(null);
  const [msg, setMsg] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!files || files.length < 2) {
      setMsg('Please attach 2 to 6 photos.');
      return;
    }
    const fd = new FormData();
    fd.append('category', category);
    fd.append('condition', condition);
    fd.append('title', title);
    fd.append('description', description);
    fd.append('price_bdt', priceBdt);
    fd.append('city', city);
    fd.append('area', area);
    if (imei) fd.append('imei', imei);
    Array.from(files).slice(0, 6).forEach((f) => fd.append('photos', f));

    try {
      const res = await apiFetch<{ listing: { _id: string; status: string } }>('/listings', {
        method: 'POST',
        idempotent: true,
        body: fd,
      });
      setMsg(`Listing created (${res.listing.status}) - ID: ${res.listing._id}`);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-lg rounded border bg-white p-6 space-y-4">
      <h1 className="text-xl font-bold">Post Electronics Ad</h1>
      <form onSubmit={handleSubmit} className="space-y-3">
        <select value={category} onChange={(e) => setCategory(e.target.value as typeof category)} className="w-full rounded border px-3 py-2">
          <option value="SMARTPHONES">Smartphones</option>
          <option value="LAPTOPS">Laptops</option>
          <option value="ELECTRONICS">Electronics</option>
        </select>
        <select value={condition} onChange={(e) => setCondition(e.target.value as typeof condition)} className="w-full rounded border px-3 py-2">
          <option value="BRAND_NEW">Brand New</option>
          <option value="LIKE_NEW">Like New</option>
          <option value="GOOD">Good</option>
          <option value="FAIR">Fair</option>
        </select>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (10-80 chars)" className="w-full rounded border px-3 py-2" required />
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (20-1500 chars)" className="w-full rounded border px-3 py-2" required />
        <input type="number" value={priceBdt} onChange={(e) => setPriceBdt(e.target.value)} placeholder="Price (BDT)" className="w-full rounded border px-3 py-2" required />
        <div className="grid grid-cols-2 gap-2">
          <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="rounded border px-3 py-2" required />
          <input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Area" className="rounded border px-3 py-2" required />
        </div>
        {category === 'SMARTPHONES' && (
          <input value={imei} onChange={(e) => setImei(e.target.value)} placeholder="Optional 15-digit IMEI" className="w-full rounded border px-3 py-2" />
        )}
        <input type="file" multiple accept="image/*" onChange={(e) => setFiles(e.target.files)} required />
        <button type="submit" className="w-full rounded bg-emerald-600 py-2 text-white font-medium">Publish Ad</button>
      </form>
      {msg && <p className="text-sm text-slate-700">{msg}</p>}
    </div>
  );
}
