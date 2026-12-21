import type { ReactNode } from 'react';
import { PackageOpen } from 'lucide-react';
import { HeritageBackground, type HeritageMotif } from '@/components/ui/HeritageBackground';
import { cn } from '@/lib/cn';

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  motif?: HeritageMotif;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  motif = 'olive-branch',
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'surface-card relative flex flex-col items-center justify-center overflow-hidden px-6 py-12 text-center',
        className,
      )}
    >
      <HeritageBackground motif={motif} className="absolute -bottom-4 end-4 h-36 w-36" />
      <div className="relative z-10 flex max-w-sm flex-col items-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-olive/10 text-olive">
          {icon ?? <PackageOpen className="h-6 w-6" strokeWidth={1.75} />}
        </span>
        <h3 className="mt-4 text-base font-bold text-charcoal">{title}</h3>
        {description && <p className="mt-1.5 text-sm text-charcoal/70">{description}</p>}
        {action && <div className="mt-5">{action}</div>}
      </div>
    </div>
  );
}
