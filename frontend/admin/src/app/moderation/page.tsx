'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';

interface ModCase {
  _id: string;
  priority: string;
  status: string;
  report_count: number;
}

export default function ModerationPage() {
  const [cases, setCases] = useState<ModCase[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    adminFetch<{ cases: ModCase[] }>('/admin/moderation/cases')
      .then((res) => setCases(res.cases))
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Moderation Cases</h1>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="space-y-2">
        {cases.map((c) => (
          <div key={c._id} className="rounded bg-white p-4 shadow-sm flex justify-between">
            <span>Case {c._id} • {c.priority}</span>
            <span className="text-xs text-slate-600">{c.status} ({c.report_count} reports)</span>
          </div>
        ))}
      </div>
    </div>
  );
}
