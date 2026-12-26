'use client';

import { Button, EmptyState } from '@/components/ui';

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-20">
      <EmptyState
        title="Something went wrong"
        description={error.message || 'An unexpected error occurred.'}
        action={<Button onClick={reset}>Try Again</Button>}
      />
    </div>
  );
}
