import type { ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/cn';

export type BadgeVariant = 'condition' | 'verified' | 'negotiable' | 'status' | 'danger' | 'neutral';

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  condition: 'bg-danger-500 text-white',
  verified: 'bg-success-100 text-success-600',
  negotiable: 'bg-warning-100 text-amber-800',
  status: 'bg-brand-100 text-brand-700',
  danger: 'bg-danger-100 text-danger-500',
  neutral: 'bg-cream-100 text-ink-700',
};

export function Badge({
  variant = 'neutral',
  className,
  children,
}: {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        BADGE_CLASSES[variant],
        className,
      )}
    >
      {variant === 'verified' && <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
      {children}
    </span>
  );
}

export function Chip({
  icon,
  children,
  className,
}: {
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-accent-100 px-3.5 py-1.5 text-xs font-semibold text-brand-950',
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

