'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminApi';

interface AuditRow {
  _id: string;
  timestamp_utc: string;
  action_type: string;
  target_type: string;
  target_id: string;
  admin_role: string | null;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    adminFetch<{ logs: AuditRow[] }>('/admin/audit-logs?limit=100')
      .then((res) => setLogs(res.logs))
      .catch((err: Error) => setError(err.message));
  }, []);

  function exportCsv() {
    const header = ['timestamp_utc', 'action_type', 'target_type', 'target_id', 'admin_role'];
    const lines = [
      header.join(','),
      ...logs.map((l) =>
        [l.timestamp_utc, l.action_type, l.target_type, l.target_id, l.admin_role ?? 'SYSTEM']
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bechakena-audit-logs-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold text-brand-950">Audit Logs (Super Admin)</h1>
        {logs.length > 0 && (
          <button onClick={exportCsv} className="rounded-full bg-brand-700 px-4 py-1.5 text-xs font-bold text-white">
            Export CSV
          </button>
        )}
      </div>
      {error && <p className="text-sm text-danger-500">{error}</p>}
      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="border-b bg-cream-100 font-bold uppercase text-ink-700">
            <tr>
              <th className="p-3">Time</th>
              <th className="p-3">Action</th>
              <th className="p-3">Target</th>
              <th className="p-3">Role</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l._id} className="border-b last:border-0">
                <td className="p-3 whitespace-nowrap">{new Date(l.timestamp_utc).toLocaleString()}</td>
                <td className="p-3 font-semibold">{l.action_type}</td>
                <td className="p-3">{l.target_type}: {l.target_id}</td>
                <td className="p-3">{l.admin_role ?? 'SYSTEM'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
