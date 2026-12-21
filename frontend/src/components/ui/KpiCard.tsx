import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface KpiCardProps {
  label: string;
  value: ReactNode;
  subtitle?: ReactNode;
  icon: ReactNode;
  tone?: 'olive' | 'green' | 'amber' | 'terracotta' | 'blueslate';
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<KpiCardProps['tone']>, string> = {
  olive: 'bg-olive/10 text-olive',
  green: 'bg-green/15 text-green',
  amber: 'bg-amber/15 text-amber',
  terracotta: 'bg-terracotta/12 text-terracotta',
  blueslate: 'bg-blueslate/15 text-blueslate',
};

export function KpiCard({ label, value, subtitle, icon, tone = 'olive', className }: KpiCardProps) {
  return (
    <div className={cn('surface-card zadna-card-interactive p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-charcoal/70">{label}</p>
          <div className="mt-2 font-sora text-2xl font-bold text-charcoal tabular-figures">
            {value}
          </div>
          {subtitle && <p className="mt-1.5 text-xs text-charcoal/70">{subtitle}</p>}
        </div>
        <span
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-btn',
            TONE_CLASSES[tone],
          )}
          aria-hidden="true"
        >
          {icon}
        </span>
      </div>
    </div>
  );
}
