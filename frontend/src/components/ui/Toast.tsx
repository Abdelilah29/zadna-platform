import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import { cn } from '@/lib/cn';

const TONE_MAP = {
  success: {
    border: 'border-green/35',
    icon: <CheckCircle2 className="h-4 w-4 text-green" strokeWidth={1.75} />,
  },
  error: {
    border: 'border-terracotta/40',
    icon: <XCircle className="h-4 w-4 text-terracotta" strokeWidth={1.75} />,
  },
  warning: {
    border: 'border-amber/40',
    icon: <AlertTriangle className="h-4 w-4 text-amber" strokeWidth={1.75} />,
  },
  info: {
    border: 'border-blueslate/40',
    icon: <Info className="h-4 w-4 text-blueslate" strokeWidth={1.75} />,
  },
} as const;

export function Toaster() {
  const items = useToastStore((s) => s.items);
  const dismiss = useToastStore((s) => s.dismiss);

  if (items.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 end-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {items.map((item) => {
        const style = TONE_MAP[item.tone];
        return (
          <div
            key={item.id}
            role="status"
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-card-compact border bg-white p-3.5 shadow-overlay',
              style.border,
            )}
          >
            <span className="mt-0.5 shrink-0">{style.icon}</span>
            <div className="min-w-0 flex-1 text-sm text-charcoal">
              <p className="font-medium">{item.title}</p>
              {item.requestId && (
                <p className="mt-0.5 text-xs text-charcoal/65">
                  ID: <Ltr>{item.requestId}</Ltr>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss"
              className="shrink-0 rounded-md p-1 text-charcoal/50 hover:bg-cream hover:text-charcoal"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
