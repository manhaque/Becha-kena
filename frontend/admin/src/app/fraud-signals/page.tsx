'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';

interface Signal {
  _id: string;
  type: string;
  score: number;
  subject_id: string;
  created_at: string;
}

export default function FraudSignalsPage() {
  const [signals, setSignals] = useState<Signal[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    adminFetch<{ signals: Signal[] }>('/admin/fraud-signals')
      .then((res) => setSignals(res.signals))
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold text-brand-950">Fraud Signals</h1>
      {error && <p className="text-sm text-danger-500">{error}</p>}
      <div className="space-y-2">
        {signals.length === 0 ? (
          <p className="text-sm text-ink-500">No unresolved fraud signals.</p>
        ) : (
          signals.map((s) => (
            <div key={s._id} className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm text-sm">
              <span className="font-bold">{s.type} (score {s.score})</span>
              <span className="text-xs text-ink-500">{new Date(s.created_at).toLocaleString()}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
