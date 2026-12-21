import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  footer?: ReactNode;
  width?: 'sm' | 'md' | 'lg';
  children: ReactNode;
}

const WIDTH_CLASSES = {
  sm: 'sm:max-w-[420px]',
  md: 'sm:max-w-[440px]',
  lg: 'sm:max-w-[520px]',
} as const;

/**
 * Responsive Drawer: right slide-over on desktop (left in RTL via logical `end-0`),
 * bottom-sheet on mobile (< 640px). Closes on Escape and backdrop click.
 */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  footer,
  width = 'lg',
  children,
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-charcoal/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={cn(
          'relative z-10 mt-auto flex max-h-[90vh] w-full flex-col rounded-t-card bg-white shadow-overlay',
          'sm:mt-0 sm:h-full sm:max-h-full sm:rounded-none sm:rounded-s-card',
          WIDTH_CLASSES[width],
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-olive/10 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-charcoal">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-charcoal/70">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn text-charcoal/70 hover:bg-cream hover:text-charcoal"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">{children}</div>

        {footer && <div className="border-t border-olive/10 bg-cream/40 px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}
