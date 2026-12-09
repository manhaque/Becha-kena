'use client';

import { useState, type FormEvent } from 'react';
import { apiFetch } from '@/lib/apiClient';

export default function LoginPage() {
  const [phone, setPhone] = useState('+88017');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'PHONE' | 'OTP'>('PHONE');
  const [message, setMessage] = useState('');
  const [accepted, setAccepted] = useState(false);

  async function handleRequestOtp(e: FormEvent) {
    e.preventDefault();
    setMessage('');
    try {
      await apiFetch('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone, purpose: 'LOGIN' }),
      });
      setStep('OTP');
      setMessage('OTP sent via SMS.');
    } catch (err) {
      setMessage((err as Error).message);
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    setMessage('');
    try {
      const res = await apiFetch<{ needsConsent?: boolean; user?: { display_name: string } }>('/auth/otp/verify', {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({
          phone,
          otp,
          platform: 'WEB',
          consents: accepted
            ? [
                { docType: 'TERMS', version: '1.0' },
                { docType: 'PRIVACY', version: '1.0' },
              ]
            : undefined,
        }),
      });
      if (res.needsConsent) {
        setMessage('New account: please accept the Terms and Privacy Policy, then press Verify again.');
        return;
      }
      setMessage(res.user ? `Logged in as ${res.user.display_name}` : 'Verification complete.');
    } catch (err) {
      setMessage((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded border bg-white p-6 space-y-4">
      <h1 className="text-xl font-bold">Sign in with Phone OTP</h1>
      {step === 'PHONE' ? (
        <form onSubmit={handleRequestOtp} className="space-y-3">
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+88017XXXXXXXX"
            className="w-full rounded border px-3 py-2"
            required
          />
          <button type="submit" className="w-full rounded bg-emerald-600 py-2 text-white font-medium">
            Send OTP
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-3">
          <input
            type="text"
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            placeholder="6-digit OTP"
            className="w-full rounded border px-3 py-2"
            required
          />
          <label className="flex items-start gap-2 text-xs text-slate-600">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            <span>I accept the Terms of Service and Privacy Policy (required for new accounts).</span>
          </label>
          <button type="submit" className="w-full rounded bg-emerald-600 py-2 text-white font-medium">
            Verify &amp; Login
          </button>
        </form>
      )}
      {message && <p className="text-sm text-slate-700">{message}</p>}
    </div>
  );
}
