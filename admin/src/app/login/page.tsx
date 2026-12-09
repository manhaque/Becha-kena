'use client';

import { useState, type FormEvent } from 'react';
import { adminFetch } from '@/lib/adminApi';

export default function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [msg, setMsg] = useState('');

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await adminFetch<{ admin: { email: string; role: string } }>('/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, totp_code: totp }),
      });
      setMsg(`Authenticated as ${res.admin.email} (${res.admin.role})`);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded bg-white p-6 shadow space-y-4">
      <h1 className="text-xl font-bold">Admin 2FA Sign In</h1>
      <form onSubmit={handleLogin} className="space-y-3">
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Admin Email" className="w-full rounded border px-3 py-2" required />
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full rounded border px-3 py-2" required />
        <input value={totp} onChange={(e) => setTotp(e.target.value)} placeholder="6-digit TOTP" className="w-full rounded border px-3 py-2" required />
        <button type="submit" className="w-full rounded bg-slate-900 py-2 text-white font-medium">Sign In</button>
      </form>
      {msg && <p className="text-sm text-slate-700">{msg}</p>}
    </div>
  );
}
