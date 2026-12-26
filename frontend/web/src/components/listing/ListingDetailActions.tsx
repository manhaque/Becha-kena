'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Flag, Heart, MessageSquare, Share2 } from 'lucide-react';
import { ReportModal } from '@/components/safety/ReportModal';
import { Button, Modal, useToast } from '@/components/ui';
import { useSession } from '@/features/auth/useSession';
import { apiFetch, ApiClientError } from '@/lib/apiClient';
import { mapApiError } from '@/lib/errors';

export function ListingDetailActions({ listingId, sellerId }: { listingId: string; sellerId: string }) {
  const router = useRouter();
  const { user, isVerified } = useSession();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [kycModal, setKycModal] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const isOwner = Boolean(user && user._id === sellerId);

  async function handleChat() {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/listings/${listingId}`)}`);
      return;
    }
    if (!isVerified) {
      setKycModal(true);
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ thread: { _id: string } }>(`/listings/${listingId}/threads`, {
        method: 'POST',
        idempotent: true,
      });
      router.push(`/chats/${res.thread._id}`);
    } catch (err) {
      if (err instanceof ApiClientError && err.payload.code === 'KYC_REQUIRED') {
        setKycModal(true);
      } else {
        toast({ title: 'Could not start chat', description: mapApiError(err).message, tone: 'error' });
      }
    } finally {
      setBusy(false);
    }
  }

  function handleSave() {
    try {
      const list = JSON.parse(localStorage.getItem('bk_saved_listings') ?? '[]') as string[];
      const next = list.includes(listingId) ? list.filter((i) => i !== listingId) : [...list, listingId];
      localStorage.setItem('bk_saved_listings', JSON.stringify(next));
      toast({ title: next.includes(listingId) ? 'Saved to favorites' : 'Removed from saved', tone: 'success' });
    } catch {
      // ignore
    }
  }

  async function handleShare() {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ url }).catch(() => {});
    } else {
      await navigator.clipboard?.writeText(url);
      toast({ title: 'Link copied!', tone: 'success' });
    }
  }

  return (
    <div className="space-y-3">
      {isOwner ? (
        <Button href={`/my-ads/${listingId}`} className="w-full" size="lg" variant="dark">
          Manage Your Ad
        </Button>
      ) : (
        <Button onClick={handleChat} loading={busy} className="w-full" size="lg">
          <MessageSquare className="h-4 w-4" /> Chat with Seller
        </Button>
      )}

      <div className="grid grid-cols-3 gap-2">
        <Button variant="ghost" size="sm" onClick={handleSave} className="border border-ink-300 bg-white">
          <Heart className="h-4 w-4" /> Save
        </Button>
        <Button variant="ghost" size="sm" onClick={handleShare} className="border border-ink-300 bg-white">
          <Share2 className="h-4 w-4" /> Share
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setReportOpen(true)} className="border border-ink-300 bg-white text-danger-500">
          <Flag className="h-4 w-4" /> Report
        </Button>
      </div>

      <Modal open={kycModal} onClose={() => setKycModal(false)} title="NID Verification Required">
        <p className="mb-4 text-sm text-ink-700">
          To keep Becha-Kena safe, only NID-verified users can start chats with sellers. Verify instantly with Porichoy.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setKycModal(false)}>Later</Button>
          <Button href="/kyc">Verify My NID</Button>
        </div>
      </Modal>

      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} targetType="LISTING" targetId={listingId} />
    </div>
  );
}
