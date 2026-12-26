'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { Badge, Button, Card, Input, Tabs, useToast } from '@/components/ui';
import { useSession } from '@/features/auth/useSession';
import { apiFetch, ApiClientError } from '@/lib/apiClient';
import { mapApiError } from '@/lib/errors';

function SettingsContent() {
  const { user, refresh, logout } = useSession();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { toast } = useToast();
  const [tab, setTab] = useState('profile');

  const [displayName, setDisplayName] = useState(user?.display_name ?? '');
  const [city, setCity] = useState(user?.default_city ?? '');
  const [area, setArea] = useState(user?.default_area ?? '');
  const [stepUpOtp, setStepUpOtp] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);

  const sessionsQuery = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: async () => (await apiFetch<{ sessions: Array<{ _id: string; device_id: string | null; last_used_at: string }> }>('/auth/sessions')).sessions,
    enabled: tab === 'security',
  });

  const blocksQuery = useQuery({
    queryKey: ['account', 'blocks'],
    queryFn: async () => (await apiFetch<{ blocks: Array<{ _id: string; blocked_id: string }> }>('/account/blocks')).blocks,
    enabled: tab === 'blocks',
  });

  const consentsQuery = useQuery({
    queryKey: ['account', 'consents'],
    queryFn: async () => (await apiFetch<{ consents: Array<{ _id: string; doc_type: string; version: string; accepted_at_utc: string }> }>('/account/consents')).consents,
    enabled: tab === 'privacy',
  });

  async function saveProfile() {
    try {
      await apiFetch('/account/me', {
        method: 'PATCH',
        idempotent: true,
        body: JSON.stringify({
          display_name: displayName.trim() || undefined,
          default_city: city.trim() || undefined,
          default_area: area.trim() || undefined,
        }),
      });
      await refresh();
      toast({ title: 'Profile updated', tone: 'success' });
    } catch (err) {
      toast({ title: 'Update failed', description: mapApiError(err).message, tone: 'error' });
    }
  }

  async function revokeSession(id: string) {
    try {
      await apiFetch(`/auth/sessions/${id}`, { method: 'DELETE' });
      await queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
      toast({ title: 'Session revoked', tone: 'success' });
    } catch (err) {
      toast({ title: 'Failed', description: mapApiError(err).message, tone: 'error' });
    }
  }

  async function unblock(id: string) {
    try {
      await apiFetch(`/account/blocks/${id}`, { method: 'DELETE' });
      await queryClient.invalidateQueries({ queryKey: ['account', 'blocks'] });
      toast({ title: 'User unblocked', tone: 'success' });
    } catch (err) {
      toast({ title: 'Failed', description: mapApiError(err).message, tone: 'error' });
    }
  }

  async function requestDeleteOtp() {
    if (!user) return;
    try {
      await apiFetch('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone: user.phone_number, purpose: 'STEP_UP' }),
      });
      setOtpRequested(true);
      toast({ title: 'Step-up OTP sent', tone: 'success' });
    } catch (err) {
      toast({ title: 'Failed', description: mapApiError(err).message, tone: 'error' });
    }
  }

  async function confirmDeleteAccount() {
    try {
      await apiFetch('/auth/step-up/verify', {
        method: 'POST',
        body: JSON.stringify({ otp: stepUpOtp }),
      });
      await apiFetch('/account/me', { method: 'DELETE', idempotent: true });
      await logout();
      toast({ title: 'Account deleted', tone: 'success' });
      router.push('/');
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        toast({ title: 'Unpaid invoices exist', description: 'Please pay your invoices on Billing before deleting your account.', tone: 'error' });
      } else {
        toast({ title: 'Could not delete account', description: mapApiError(err).message, tone: 'error' });
      }
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <h1 className="text-3xl font-extrabold text-ink-900">Account Settings</h1>

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'profile', label: 'Profile' },
          { value: 'security', label: 'Security' },
          { value: 'blocks', label: 'Blocked Users' },
          { value: 'privacy', label: 'Privacy' },
          { value: 'danger', label: 'Delete Account' },
        ]}
      />

      {tab === 'profile' && (
        <Card className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-ink-700">Display Name</label>
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-ink-700">Default City</label>
              <Input value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-ink-700">Default Area</label>
              <Input value={area} onChange={(e) => setArea(e.target.value)} />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 text-xs text-ink-500">
            <span>Status: <Badge variant={user?.status === 'VERIFIED' ? 'verified' : 'status'}>{user?.status}</Badge></span>
            <Button onClick={saveProfile}>Save Changes</Button>
          </div>
        </Card>
      )}

      {tab === 'security' && (
        <Card className="space-y-3">
          {(sessionsQuery.data ?? []).map((s) => (
            <div key={s._id} className="flex items-center justify-between border-b border-ink-300/40 pb-2 text-sm last:border-0">
              <div>
                <p className="font-semibold">{s.device_id ?? 'Device'}</p>
                <p className="text-xs text-ink-500">Last used: {new Date(s.last_used_at).toLocaleString('en-BD')}</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => revokeSession(s._id)}>Revoke</Button>
            </div>
          ))}
          <Button variant="danger" size="sm" onClick={async () => { await apiFetch('/auth/logout-all', { method: 'POST' }); await logout(); router.push('/'); }}>
            Log out of all devices
          </Button>
        </Card>
      )}

      {tab === 'blocks' && (
        <Card className="space-y-3">
          {(blocksQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-ink-500">You have not blocked anyone.</p>
          ) : (
            (blocksQuery.data ?? []).map((b) => (
              <div key={b._id} className="flex items-center justify-between text-sm">
                <span>Blocked user</span>
                <Button size="sm" variant="ghost" onClick={() => unblock(b.blocked_id)}>Unblock</Button>
              </div>
            ))
          )}
        </Card>
      )}

      {tab === 'privacy' && (
        <Card className="space-y-2 text-sm">
          {(consentsQuery.data ?? []).map((c) => (
            <div key={c._id} className="flex items-center justify-between border-b border-ink-300/40 pb-2 last:border-0">
              <span className="font-semibold">{c.doc_type} v{c.version}</span>
              <span className="text-xs text-ink-500">{new Date(c.accepted_at_utc).toLocaleDateString('en-BD')}</span>
            </div>
          ))}
        </Card>
      )}

      {tab === 'danger' && (
        <Card className="space-y-4 border border-danger-500/40">
          <h2 className="text-base font-bold text-danger-500">Delete Account</h2>
          <p className="text-sm text-ink-700">
            Deleting your account anonymizes your profile, closes active ads, and revokes all sessions. Unpaid seller fee invoices must be settled first.
          </p>
          {!otpRequested ? (
            <Button variant="danger" onClick={requestDeleteOtp}>Send Step-Up OTP</Button>
          ) : (
            <div className="flex gap-2">
              <Input value={stepUpOtp} onChange={(e) => setStepUpOtp(e.target.value)} placeholder="6-digit OTP" maxLength={6} />
              <Button variant="danger" onClick={confirmDeleteAccount}>Confirm Delete</Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <RequireAuth>
      <SettingsContent />
    </RequireAuth>
  );
}
