import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Bell, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import { getAdminWarehouses } from '@/api/admin';
import { getAlerts } from '@/api/inventory';
import { queryKeys } from '@/api/queryKeys';
import { translateApiError } from '@/api/errors';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { formatAlgiersDate, type SupportedLang } from '@/lib/format';
import { cn } from '@/lib/cn';

interface WarehouseAlertsPageProps {
  showWarehouseFilter?: boolean;
}

export function WarehouseAlertsPage({ showWarehouseFilter = false }: WarehouseAlertsPageProps) {
  const { t, i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [warehouseId, setWarehouseId] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const warehousesQuery = useQuery({
    queryKey: queryKeys.adminWarehouses(),
    queryFn: getAdminWarehouses,
    enabled: showWarehouseFilter,
  });

  const alertsQuery = useQuery({
    queryKey: queryKeys.alerts({
      is_resolved: filter === 'all' ? undefined : filter === 'resolved',
      warehouse_id: warehouseId || undefined,
      page,
      page_size: pageSize,
    }),
    queryFn: () =>
      getAlerts({
        is_resolved: filter === 'all' ? undefined : filter === 'resolved',
        warehouse_id: warehouseId || undefined,
        page,
        page_size: pageSize,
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
              onClick={() => {
                setFilter(k);
                setPage(1);
              }}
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

      {showWarehouseFilter && (
        <div className="surface-card space-y-3 p-4">
          <label className="flex flex-col gap-1 text-xs font-semibold sm:max-w-sm">
            {t('inventory.colWarehouse')}
            <select
              aria-label={t('inventory.colWarehouse')}
              value={warehouseId}
              onChange={(event) => {
                setWarehouseId(event.target.value);
                setPage(1);
              }}
              className="rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm font-normal"
            >
              <option value="">{t('inventory.selectWarehouse')}</option>
              {(warehousesQuery.data ?? []).map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.code} — {warehouse.name_fr}
                </option>
              ))}
            </select>
          </label>
          {warehousesQuery.isError && (
            <ErrorBanner
              message={translateApiError(warehousesQuery.error)}
              onRetry={() => void warehousesQuery.refetch()}
            />
          )}
        </div>
      )}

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
                    {showWarehouseFilter && (
                      <>
                        {warehousesQuery.data?.find(
                          (warehouse) => warehouse.id === alert.warehouse_id,
                        )?.name_fr ?? alert.warehouse_id}
                        {' · '}
                      </>
                    )}
                    <Ltr>{formatAlgiersDate(alert.created_at, lang)}</Ltr>
                  </p>
                </div>
              </div>
              <span
                className={cn(
                  'shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold text-charcoal',
                  alert.is_resolved ? 'border-green/30 bg-green/15' : 'border-amber/35 bg-amber/15',
                )}
              >
                {alert.is_resolved ? t('inventory.resolved') : t('inventory.open')}
              </span>
            </article>
          ))}
        </div>
      )}

      {!alertsQuery.isLoading && (alertsQuery.data?.total ?? 0) > pageSize && (
        <div className="flex items-center justify-between rounded-card-compact border border-olive/10 bg-white px-4 py-2.5 text-xs text-charcoal/80">
          <span>
            <Ltr>
              {page} / {Math.ceil((alertsQuery.data?.total ?? 0) / pageSize)} (
              {alertsQuery.data?.total})
            </Ltr>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
              aria-label="Previous page"
              className="flex h-8 w-8 items-center justify-center rounded-btn border border-olive/15 text-olive hover:border-olive/40 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              disabled={page >= Math.ceil((alertsQuery.data?.total ?? 0) / pageSize)}
              onClick={() => setPage((current) => current + 1)}
              aria-label="Next page"
              className="flex h-8 w-8 items-center justify-center rounded-btn border border-olive/15 text-olive hover:border-olive/40 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
