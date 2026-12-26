import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BandTone = 'cream' | 'purple' | 'dark' | 'lime';

const BAND_CLASSES: Record<BandTone, string> = {
  cream: 'bg-cream-50 text-ink-900',
  purple: 'bg-gradient-to-r from-brand-700 to-brand-600 text-white',
  dark: 'bg-brand-950 text-white',
  lime: 'bg-accent-400 text-brand-950',
};

export function Band({
  tone = 'cream',
  className,
  children,
}: {
  tone?: BandTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn('w-full py-10 md:py-12', BAND_CLASSES[tone], className)}>
      <div className="mx-auto max-w-[1200px] px-4 md:px-6">{children}</div>
    </section>
  );
}

export function Section({
  title,
  subtitle,
  action,
  icon,
  dark = false,
  className,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  icon?: ReactNode;
  dark?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('space-y-5', className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className={cn('flex items-center gap-2 text-2xl font-extrabold tracking-tight', dark ? 'text-white' : 'text-ink-900')}>
            {icon}
            {title}
          </h2>
          {subtitle && (
            <p className={cn('mt-0.5 text-sm', dark ? 'text-brand-100/80' : 'text-ink-500')}>{subtitle}</p>
          )}
        </div>
        {action && <div>{action}</div>}
      </div>
      {children}
    </div>
  );
}

