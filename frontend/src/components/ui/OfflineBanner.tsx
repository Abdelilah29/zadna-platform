import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

export function OfflineBanner({
  forceOffline,
  pendingCount,
  className,
}: {
  forceOffline?: boolean;
  pendingCount?: number;
  className?: string;
}) {
  const { i18n } = useTranslation();
  const isAr = i18n.language.toLowerCase().startsWith('ar');
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (online && !forceOffline) return null;

  return (
    <div
      role="status"
      className={cn(
        'flex items-center justify-center gap-2 border-b border-amber/35 bg-amber/15 px-4 py-2 text-xs font-semibold text-charcoal',
        className,
      )}
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber" strokeWidth={1.75} />
      <span>
        {isAr ? 'وضع عدم الاتصال' : 'Mode hors-ligne'}
        {pendingCount && pendingCount > 0
          ? isAr
            ? ` · ${pendingCount} في انتظار المزامنة`
            : ` · ${pendingCount} en attente de synchro`
          : ''}
      </span>
    </div>
  );
}
