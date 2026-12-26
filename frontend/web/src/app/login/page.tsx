'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { MessageSquare, ShieldCheck, Tag } from 'lucide-react';
import { Button, Card, Checkbox, Chip, Input, OtpInput, useToast } from '@/components/ui';
import { useSession } from '@/features/auth/useSession';
import { apiFetch, ApiClientError } from '@/lib/apiClient';
import { mapApiError } from '@/lib/errors';

const BD_PHONE_REGEX = /^\+8801[3-9]\d{8}$/;

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = params.get('next') || '/';
  const { refresh } = useSession();
  const { toast } = useToast();

  const [step, setStep] = useState<'PHONE' | 'OTP' | 'CONSENT'>('PHONE');
  const [localPhone, setLocalPhone] = useState('17');
  const [otp, setOtp] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendSec, setResendSec] = useState(0);

  useEffect(() => {
    if (resendSec <= 0) return;
    const t = window.setInterval(() => setResendSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [resendSec]);

  const fullPhone = `+880${localPhone.replace(/\D/g, '')}`;

  async function requestOtp(e?: FormEvent) {
    e?.preventDefault();
    setError('');
    if (!BD_PHONE_REGEX.test(fullPhone)) {
      setError('Enter a valid Bangladesh number (e.g. 17XXXXXXXX).');
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone: fullPhone, purpose: 'LOGIN' }),
      });
      setStep('OTP');
      setResendSec(60);
      toast({ title: 'OTP sent', description: 'Check your SMS. Code expires in 5 minutes.', tone: 'success' });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 429) {
        const retry = Number((err.payload.details as { retryAfterSeconds?: number } | undefined)?.retryAfterSeconds ?? 60);
        setResendSec(retry);
        setError(`Too many requests. Please try again in ${retry}s.`);
      } else {
        setError(mapApiError(err).message);
      }
    } finally {
      setLoading(false);
    }
  }

  async function verifyOtp(e: FormEvent, withConsent = false) {
    e.preventDefault();
    setError('');
    if (otp.length !== 6) {
      setError('Enter the 6-digit OTP code.');
      return;
    }
    if (withConsent) {
      if (displayName.trim().length < 3 || displayName.trim().length > 30) {
        setError('Display name must be between 3 and 30 characters.');
        return;
      }
      if (!acceptTerms || !acceptPrivacy) {
        setError('Please accept both Terms of Service and Privacy Policy.');
        return;
      }
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ needsConsent?: boolean; user?: { display_name: string } }>('/auth/otp/verify', {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({
          phone: fullPhone,
          otp,
          platform: 'WEB',
          ...(withConsent
            ? {
                displayName: displayName.trim(),
                consents: [
                  { docType: 'TERMS', version: '1.0' },
                  { docType: 'PRIVACY', version: '1.0' },
                ],
              }
            : {}),
        }),
      });

      if (res.needsConsent) {
        setStep('CONSENT');
        return;
      }

      await refresh();
      toast({ title: 'Welcome to Becha-Kena!', description: `Signed in as ${res.user?.display_name ?? 'user'}.`, tone: 'success' });
      router.replace(nextPath.startsWith('/') ? nextPath : '/');
    } catch (err) {
      if (err instanceof ApiClientError && err.payload.code === 'OTP_EXPIRED') {
        setStep('PHONE');
        setOtp('');
        setError('Your OTP expired. Please request a new code.');
      } else if (err instanceof ApiClientError && err.payload.code === 'INVALID_OTP') {
        const rem = (err.payload.details as { remainingAttempts?: number } | undefined)?.remainingAttempts;
        setError(rem !== undefined ? `Invalid OTP. ${rem} attempts remaining.` : err.payload.message);
      } else {
        setError(mapApiError(err).message);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-4xl overflow-hidden rounded-3xl bg-white shadow-[var(--shadow-card-hover)] md:grid-cols-2">
      <div className="flex flex-col justify-between bg-gradient-to-br from-brand-950 via-brand-700 to-brand-600 p-8 text-white md:p-10">
        <div className="space-y-4">
          <span className="inline-block rounded-lg bg-accent-400 px-3 py-1 text-xs font-extrabold text-brand-950">
            VERIFIED MARKETPLACE
          </span>
          <h1 className="text-3xl font-extrabold leading-tight">
            Sign in safely with your phone.
          </h1>
          <p className="text-sm text-brand-100/85">
            No passwords to remember. Buy and sell smartphones, laptops, and electronics with NID-verified users across Bangladesh.
          </p>
        </div>
        <div className="mt-8 flex flex-wrap gap-2">
          <Chip icon={<ShieldCheck className="h-3.5 w-3.5" />}>100% NID Verified</Chip>
          <Chip icon={<MessageSquare className="h-3.5 w-3.5" />}>Real-Time Chat</Chip>
          <Chip icon={<Tag className="h-3.5 w-3.5" />}>Free to List</Chip>
        </div>
      </div>

      <Card className="rounded-none p-8 shadow-none md:p-10">
        {step === 'PHONE' && (
          <form onSubmit={requestOtp} className="space-y-5">
            <div>
              <h2 className="text-xl font-extrabold text-ink-900">Enter your phone number</h2>
              <p className="mt-1 text-sm text-ink-500">We&apos;ll send a 6-digit verification code via SMS.</p>
            </div>
            <div>
              <label htmlFor="phone" className="mb-1.5 block text-xs font-semibold text-ink-700">
                Bangladesh Mobile Number
              </label>
              <div className="flex items-center overflow-hidden rounded-xl border border-ink-300 bg-white focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-500/25">
                <span className="border-r border-ink-300 bg-cream-50 px-3.5 py-2.5 text-sm font-bold text-ink-700">
                  +880
                </span>
                <input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  value={localPhone}
                  onChange={(e) => setLocalPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="17XXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm text-ink-900 focus:outline-none"
                  required
                />
              </div>
            </div>
            {error && <p className="rounded-xl bg-danger-100 px-3 py-2 text-xs font-semibold text-danger-500">{error}</p>}
            <Button type="submit" loading={loading} className="w-full" size="lg">
              Send OTP Code
            </Button>
          </form>
        )}

        {step === 'OTP' && (
          <form onSubmit={(e) => verifyOtp(e, false)} className="space-y-5">
            <div>
              <h2 className="text-xl font-extrabold text-ink-900">Enter verification code</h2>
              <p className="mt-1 text-sm text-ink-500">
                Sent to <strong className="text-ink-900">{fullPhone}</strong>. Valid for 5 minutes.
              </p>
            </div>
            <OtpInput value={otp} onChange={setOtp} disabled={loading} />
            {error && <p className="rounded-xl bg-danger-100 px-3 py-2 text-xs font-semibold text-danger-500">{error}</p>}
            <Button type="submit" loading={loading} className="w-full" size="lg">
              Verify &amp; Continue
            </Button>
            <div className="flex items-center justify-between text-xs text-ink-500">
              <button type="button" onClick={() => { setStep('PHONE'); setOtp(''); setError(''); }} className="underline">
                Change number
              </button>
              <button
                type="button"
                disabled={resendSec > 0 || loading}
                onClick={() => requestOtp()}
                className="font-semibold text-brand-700 disabled:text-ink-500"
              >
                {resendSec > 0 ? `Resend in ${resendSec}s` : 'Resend OTP'}
              </button>
            </div>
          </form>
        )}

        {step === 'CONSENT' && (
          <form onSubmit={(e) => verifyOtp(e, true)} className="space-y-5">
            <div>
              <h2 className="text-xl font-extrabold text-ink-900">Create your account</h2>
              <p className="mt-1 text-sm text-ink-500">Almost there! Choose a display name and accept our policies.</p>
            </div>
            <div>
              <label htmlFor="displayName" className="mb-1.5 block text-xs font-semibold text-ink-700">
                Display Name (3–30 chars)
              </label>
              <Input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Rahim Ahmed"
                required
              />
            </div>
            <div className="space-y-2.5 text-xs text-ink-700">
              <label className="flex items-start gap-2.5">
                <Checkbox checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} />
                <span>
                  I accept the <Link href="/terms" className="font-semibold text-brand-700 underline">Terms of Service</Link> (v1.0).
                </span>
              </label>
              <label className="flex items-start gap-2.5">
                <Checkbox checked={acceptPrivacy} onChange={(e) => setAcceptPrivacy(e.target.checked)} />
                <span>
                  I accept the <Link href="/privacy" className="font-semibold text-brand-700 underline">Privacy Policy</Link> (v1.0).
                </span>
              </label>
            </div>
            {error && <p className="rounded-xl bg-danger-100 px-3 py-2 text-xs font-semibold text-danger-500">{error}</p>}
            <Button type="submit" loading={loading} className="w-full" size="lg">
              Create Account &amp; Sign In
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-10 md:px-6 md:py-16">
      <Suspense fallback={<div className="py-12 text-center text-sm text-ink-500">Loading...</div>}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
