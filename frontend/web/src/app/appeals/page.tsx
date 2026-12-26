'use client';

import { useQuery } from '@tanstack/react-query';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { Badge, Button, Card, EmptyState, Spinner } from '@/components/ui';
import { apiFetch } from '@/lib/apiClient';

interface AppealRow {
  _id: string;
  enforcement_type: string;
  status: string;
  statement: string;
  filed_at: string;
}

function AppealsContent() {
  const query = useQuery<AppealRow[]>({
    queryKey: ['appeals'],
    queryFn: async () => (await apiFetch<{ appeals: AppealRow[] }>('/appeals')).appeals,
  });

  const rows = query.data ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold text-ink-900">Appeals</h1>
        <Button href="/appeals/new">New Appeal</Button>
      </div>

      {query.isLoading ? (
        <div className="flex justify-center py-10"><Spinner className="h-7 w-7" /></div>
      ) : rows.length === 0 ? (
        <EmptyState title="No appeals filed" description="You can contest suspensions, bans, listing removals, or fee invoices here." />
      ) : (
        <div className="space-y-3">
          {rows.map((a) => (
            <Card key={a._id} className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-ink-900">{a.enforcement_type}</span>
                <Badge variant={a.status === 'APPROVED' ? 'verified' : a.status === 'REJECTED' ? 'danger' : 'status'}>
                  {a.status}
                </Badge>
              </div>
              <p className="text-sm text-ink-700">{a.statement}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AppealsPage() {
  return (
    <RequireAuth>
      <AppealsContent />
    </RequireAuth>
  );
}
