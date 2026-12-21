import { AlertCircle, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Ltr } from '@/components/ui/Ltr';
import { cn } from '@/lib/cn';

export interface ErrorBannerProps {
  message: string;
  requestId?: string | null;
  onRetry?: () => void;
  className?: string;
}

export function ErrorBanner({ message, requestId, onRetry, className }: ErrorBannerProps) {
  const { t } = useTranslation();

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-card-compact border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-sm text-charcoal',
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" strokeWidth={1.75} />
        <div>
          <p className="font-medium">{message}</p>
          {requestId && (
            <p className="mt-0.5 text-xs text-charcoal/70">
              {t('errors.requestIdLabel')}: <Ltr>{requestId}</Ltr>
            </p>
          )}
        </div>
      </div>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />}
        >
          {t('common.retry')}
        </Button>
      )}
    </div>
  );
}
