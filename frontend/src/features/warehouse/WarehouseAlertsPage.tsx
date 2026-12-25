import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Bell, CheckCircle2 } from 'lucide-react';
import { getAlerts } from '@/api/inventory';
import { queryKeys } from '@/api/queryKeys';
import { translateApiError } from '@/api/errors';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { formatAlgiersDate, type SupportedLang } from '@/lib/format';
import { cn } from '@/lib/cn';

export function WarehouseAlertsPage() {
  const { t, i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open');

  const alertsQuery = useQuery({
    queryKey: queryKeys.alerts({
      is_resolved: filter === 'all' ? undefined : filter === 'resolved',
    }),
    queryFn: () =>
      getAlerts({
        is_resolved: filter === 'all' ? undefined : filter === 'resolved',
      }),
  });

  const alerts = alertsQuery.data?.items ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">{t('inventory.alertsTitle')}</h1>
          <p className="mt-1 text-sm text-charcoal/70">{t('inventory.alertsSubtitle')}</p>
        </div>

        <div className="flex items-center gap-1 rounded-btn border border-olive/10 bg-white p-1 shadow-rest">
          {(['open', 'resolved', 'all'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={cn(
                'rounded-btn px-3 py-1.5 text-xs font-semibold transition',
                filter === k
                  ? 'bg-olive text-cream shadow-rest'
                  : 'text-charcoal/75 hover:text-charcoal',
              )}
            >
              {k === 'open'
                ? t('inventory.showOpen')
                : k === 'resolved'
                  ? t('inventory.showResolved')
                  : t('inventory.showAll')}
            </button>
          ))}
        </div>
      </div>

      {alertsQuery.isError && (
        <ErrorBanner
          message={translateApiError(alertsQuery.error)}
          onRetry={() => void alertsQuery.refetch()}
        />
      )}

      {alertsQuery.isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="surface-card h-20 zadna-skeleton" />
          ))}
        </div>
      ) : alerts.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" strokeWidth={1.75} />}
          title={t('inventory.noAlerts')}
        />
      ) : (
        <div className="space-y-3">
          {alerts.map((alert) => (
            <article
              key={alert.id}
              className="surface-card flex items-start justify-between gap-4 p-4"
            >
              <div className="flex items-start gap-3">
                {alert.is_resolved ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green" strokeWidth={2} />
                ) : (
                  <AlertTriangle
                    className={cn(
                      'mt-0.5 h-5 w-5 shrink-0',
                      alert.alert_type === 'OUT_OF_STOCK' ? 'text-terracotta' : 'text-amber',
                    )}
                    strokeWidth={2}
                  />
                )}
                <div>
                  <p className="text-sm font-bold text-charcoal">{alert.product.name_fr}</p>
                  <p className="mt-0.5 text-xs text-charcoal/80">{alert.message}</p>
                  <p className="mt-1 text-[11px] text-charcoal/60">
                    <Ltr>{formatAlgiersDate(alert.created_at, lang)}</Ltr>
                  </p>
                </div>
              </div>
              <span
                className={cn(
                  'shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold text-charcoal',
                  alert.is_resolved
                    ? 'border-green/30 bg-green/15'
                    : 'border-amber/35 bg-amber/15',
                )}
              >
                {alert.is_resolved ? t('inventory.resolved') : t('inventory.open')}
              </span>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
