'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';

interface KycItem {
  _id: string;
  submission_type: string;
  status: string;
  nid_last4: string | null;
  flags?: string[];
  claimed_by?: string | null;
  created_at?: string;
}

interface MediaState {
  signedUrl: string;
  watermark: string;
  expiresAt: number;
}

export default function KycQueuePage() {
  const [queue, setQueue] = useState<KycItem[]>([]);
  const [active, setActive] = useState<KycItem | null>(null);
  const [media, setMedia] = useState<MediaState | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [firstName, setFirstName] = useState('');
  const [rejectReason, setRejectReason] = useState('FACE_MISMATCH');
  const [statusMsg, setStatusMsg] = useState('');

  async function loadQueue() {
    try {
      const res = await adminFetch<{ queue: KycItem[] }>('/admin/kyc/queue');
      setQueue(res.queue);
    } catch (err) {
      setStatusMsg((err as Error).message);
    }
  }

  useEffect(() => {
    void loadQueue();
  }, []);

  useEffect(() => {
    if (!media) {
      setRemainingSec(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((media.expiresAt - Date.now()) / 1000));
      setRemainingSec(left);
      if (left === 0) setMedia(null);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [media]);

  async function openReview(item: KycItem) {
    setStatusMsg('');
    try {
      await adminFetch(`/admin/kyc/${item._id}/claim`, { method: 'POST' });
      setActive(item);
      await loadSelfie(item._id);
    } catch (err) {
      setStatusMsg((err as Error).message);
    }
  }

  async function loadSelfie(id: string) {
    try {
      const res = await adminFetch<{ signedUrl: string; watermark: string; expiresInSeconds: number }>(
        `/admin/kyc/${id}/media/selfie`,
      );
      setMedia({
        signedUrl: res.signedUrl,
        watermark: res.watermark,
        expiresAt: Date.now() + res.expiresInSeconds * 1000,
      });
    } catch (err) {
      setStatusMsg((err as Error).message);
    }
  }

  async function decide(decision: 'APPROVE' | 'REJECT' | 'REQUEST_RECAPTURE' | 'FLAG_FORGERY') {
    if (!active) return;
    try {
      await adminFetch(`/admin/kyc/${active._id}/decision`, {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({
          decision,
          ...(decision === 'APPROVE' && firstName.trim() ? { verified_first_name: firstName.trim() } : {}),
          ...(decision !== 'APPROVE' ? { reject_reason: rejectReason } : {}),
        }),
      });
      setActive(null);
      setMedia(null);
      setFirstName('');
      await loadQueue();
    } catch (err) {
      setStatusMsg((err as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold text-brand-950">KYC Fallback Review Queue</h1>
      {statusMsg && <p className="rounded-xl bg-red-100 px-3 py-2 text-xs font-semibold text-danger-500">{statusMsg}</p>}

      <div className="space-y-2">
        {queue.length === 0 ? (
          <p className="text-sm text-ink-500">No pending fallback KYC submissions.</p>
        ) : (
          queue.map((item) => (
            <div key={item._id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <div>
                <p className="font-bold">{item.submission_type} • NID ****{item.nid_last4 ?? '????'}</p>
                <p className="text-xs text-ink-500">
                  {item.status} {item.flags?.length ? `• Flags: ${item.flags.join(', ')}` : ''}
                </p>
              </div>
              <button onClick={() => openReview(item)} className="rounded-full bg-brand-700 px-4 py-1.5 text-xs font-bold text-white">
                Claim &amp; Review
              </button>
            </div>
          ))
        )}
      </div>

      {/* Watermarked 60s Review Drawer */}
      {active && (
        <div className="fixed inset-0 z-50 flex justify-end bg-brand-950/60" role="dialog" aria-modal="true">
          <div className="flex h-full w-full max-w-md flex-col gap-4 overflow-y-auto bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-brand-950">Review NID ****{active.nid_last4 ?? '????'}</h2>
              <button onClick={() => { setActive(null); setMedia(null); }} className="text-sm font-bold text-ink-500">
                Close ✕
              </button>
            </div>

            <div className="rounded-2xl border bg-cream-50 p-3">
              {media ? (
                <div className="relative overflow-hidden rounded-xl" onContextMenu={(e) => e.preventDefault()}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={media.signedUrl}
                    alt="Watermarked KYC selfie"
                    draggable={false}
                    className="h-64 w-full select-none object-contain bg-brand-950/5"
                  />
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="-rotate-12 rounded bg-brand-950/50 px-3 py-1 text-[10px] font-bold text-white">
                      {media.watermark}
                    </span>
                  </div>
                  <p className="mt-2 text-center text-xs font-semibold text-ink-500">
                    Signed URL expires in {remainingSec}s (audit logged)
                  </p>
                </div>
              ) : (
                <div className="flex h-40 flex-col items-center justify-center gap-2 text-xs text-ink-500">
                  <span>Signed media hidden/expired.</span>
                  <button onClick={() => loadSelfie(active._id)} className="rounded-full bg-brand-100 px-3 py-1 font-bold text-brand-700">
                    Reload image
                  </button>
                </div>
              )}
            </div>

            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Verified First Name (for Approve)"
              className="w-full rounded-xl border px-3 py-2 text-sm"
            />

            <select
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-sm"
            >
              <option value="FACE_MISMATCH">Face Mismatch</option>
              <option value="BLURRY_SELFIE">Blurry Selfie</option>
              <option value="DATA_MISMATCH">NID Data Mismatch</option>
              <option value="SUSPECTED_FORGERY">Suspected Forgery</option>
            </select>

            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => decide('APPROVE')} className="rounded-full bg-success-600 py-2 text-xs font-bold text-white">Approve</button>
              <button onClick={() => decide('REJECT')} className="rounded-full bg-danger-500 py-2 text-xs font-bold text-white">Reject</button>
              <button onClick={() => decide('REQUEST_RECAPTURE')} className="rounded-full bg-brand-100 py-2 text-xs font-bold text-brand-700">Recapture</button>
              <button onClick={() => decide('FLAG_FORGERY')} className="rounded-full bg-brand-950 py-2 text-xs font-bold text-white">Flag Forgery</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
