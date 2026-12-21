import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock } from 'lucide-react';
import { checkHealth } from '@/api/health';

export function ServerWakingBanner() {
  const { t } = useTranslation();
  const [waking, setWaking] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) setWaking(true);
    }, 3000);

    checkHealth()
      .catch(() => {
        // Silent: startup liveness probe only controls cold-start banner
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (active) setWaking(false);
      });

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  if (!waking) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 border-b border-amber/30 bg-amber/15 px-4 py-2 text-xs font-medium text-charcoal"
    >
      <Clock className="h-4 w-4 shrink-0 text-amber" strokeWidth={1.75} />
      <span>{t('auth.serverWaking')}</span>
    </div>
  );
}
