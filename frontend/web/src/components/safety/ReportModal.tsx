'use client';

import { useState, type FormEvent } from 'react';
import { Button, Modal, Textarea, useToast } from '@/components/ui';
import { apiFetch } from '@/lib/apiClient';
import { mapApiError } from '@/lib/errors';

const REASONS = [
  { value: 'SUSPECTED_SCAM', label: 'Scam or advance payment request' },
  { value: 'STOLEN_OR_FAKE', label: 'Fake or suspected stolen item' },
  { value: 'WRONG_CATEGORY', label: 'Wrong category / spam' },
  { value: 'OFFENSIVE', label: 'Offensive content or harassment' },
  { value: 'OTHER', label: 'Other' },
];

export function ReportModal({
  open,
  onClose,
  targetType,
  targetId,
}: {
  open: boolean;
  onClose: () => void;
  targetType: 'LISTING' | 'USER' | 'CHAT';
  targetId: string;
}) {
  const { toast } = useToast();
  const [reason, setReason] = useState(REASONS[0].value);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiFetch('/reports', {
        method: 'POST',
        idempotent: true,
        body: JSON.stringify({
          target_type: targetType,
          target_id: targetId,
          reason_code: reason,
          ...(note.trim() ? { note: note.trim() } : {}),
        }),
      });
      toast({ title: 'Report submitted', description: 'Our safety team will review this shortly.', tone: 'success' });
      setNote('');
      onClose();
    } catch (err) {
      setError(mapApiError(err).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Report ${targetType.toLowerCase()}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          {REASONS.map((r) => (
            <label key={r.value} className="flex cursor-pointer items-center gap-2 rounded-xl border border-ink-300/70 px-3 py-2 text-sm hover:bg-cream-50">
              <input
                type="radio"
                name="reportReason"
                value={r.value}
                checked={reason === r.value}
                onChange={() => setReason(r.value)}
                className="accent-brand-700"
              />
              <span>{r.label}</span>
            </label>
          ))}
        </div>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          placeholder="Optional details for our moderation team (max 500 chars)"
        />
        {error && <p className="text-xs font-semibold text-danger-500">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger" loading={loading}>Submit Report</Button>
        </div>
      </form>
    </Modal>
  );
}
