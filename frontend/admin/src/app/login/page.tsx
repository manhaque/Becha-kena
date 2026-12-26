'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { adminFetch } from '@/lib/adminApi';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [msg, setMsg] = useState('');

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setMsg('');
    try {
      const res = await adminFetch<{ admin: { _id: string; email: string; full_name: string; role: string } }>(
        '/admin/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password, totp_code: totp }),
        },
      );
      sessionStorage.setItem('bk_admin_profile', JSON.stringify(res.admin));
      setMsg(`Authenticated as ${res.admin.email} (${res.admin.role})`);
      router.push('/');
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-2xl bg-white p-7 shadow-md space-y-4">
      <h1 className="text-2xl font-extrabold text-brand-950">Admin 2FA Sign In</h1>
      <p className="text-xs text-ink-500">Email, password, and 6-digit TOTP authenticator code required.</p>
      <form onSubmit={handleLogin} className="space-y-3">
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Admin Email" className="w-full rounded-xl border px-3.5 py-2.5 text-sm" required />
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full rounded-xl border px-3.5 py-2.5 text-sm" required />
        <input value={totp} onChange={(e) => setTotp(e.target.value)} placeholder="6-digit TOTP Code" maxLength={6} className="w-full rounded-xl border px-3.5 py-2.5 text-sm" required />
        <button type="submit" className="w-full rounded-full bg-brand-700 py-2.5 text-sm font-bold text-white hover:bg-brand-600">
          Sign In
        </button>
      </form>
      {msg && <p className="text-sm text-ink-700">{msg}</p>}
    </div>
  );
}
