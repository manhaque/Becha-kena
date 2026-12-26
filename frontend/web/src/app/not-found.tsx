import { Button, EmptyState } from '@/components/ui';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20">
      <EmptyState
        title="Page not found"
        description="The page you're looking for doesn't exist or has been moved."
        action={<Button href="/">Back to Home</Button>}
      />
    </div>
  );
}
