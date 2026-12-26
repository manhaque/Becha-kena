'use client';

import { useState, type FormEvent } from 'react';
import { adminFetch } from '@/lib/adminApi';

export default function AdminSettingsPage() {
  const [key, setKey] = useState('flat_fee_bdt');
  const [value, setValue] = useState('100');
  const [msg, setMsg] = useState('');

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    try {
      const parsed = !Number.isNaN(Number(value)) && value.trim() !== '' ? Number(value) : value;
      await adminFetch('/admin/config', {
        method: 'PATCH',
        idempotent: true,
        body: JSON.stringify({ key, value: parsed }),
      });
      setMsg(`Updated ${key} = ${String(parsed)}`);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-lg rounded-2xl bg-white p-6 shadow-sm space-y-4">
      <h1 className="text-2xl font-extrabold text-brand-950">App Config (Super Admin)</h1>
      <form onSubmit={handleSave} className="space-y-3">
        <select value={key} onChange={(e) => setKey(e.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm">
          <option value="flat_fee_bdt">flat_fee_bdt</option>
          <option value="vat_percent">vat_percent</option>
          <option value="max_active_slots">max_active_slots</option>
          <option value="listing_ttl_days">listing_ttl_days</option>
          <option value="min_supported_app_version">min_supported_app_version</option>
        </select>
        <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Value" className="w-full rounded-xl border px-3 py-2 text-sm" required />
        <button type="submit" className="rounded-full bg-brand-700 px-5 py-2 text-sm font-bold text-white">Save Config</button>
      </form>
      {msg && <p className="text-sm text-ink-700">{msg}</p>}
    </div>
  );
}
