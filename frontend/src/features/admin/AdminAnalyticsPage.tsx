import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Banknote, Percent, ShoppingBag } from 'lucide-react';
import { getAdminAnalytics } from '@/api/governance';
import { queryKeys } from '@/api/queryKeys';
import { translateApiError } from '@/api/errors';
import { KpiCard } from '@/components/ui/KpiCard';
import { StatusPill } from '@/components/ui/StatusPill';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { formatDzd, type SupportedLang } from '@/lib/format';
import type { OrderStatus } from '@/api/types';

const STATUS_LIST: OrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
];

export function AdminAnalyticsPage() {
  const { t, i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const analyticsQuery = useQuery({
    queryKey: queryKeys.adminAnalytics(),
    queryFn: getAdminAnalytics,
  });

  const data = analyticsQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">{t('governance.analyticsTitle')}</h1>
        <p className="mt-1 text-sm text-charcoal/70">{t('governance.analyticsSubtitle')}</p>
      </div>

      {analyticsQuery.isError && (
        <ErrorBanner
          message={translateApiError(analyticsQuery.error)}
          onRetry={() => void analyticsQuery.refetch()}
        />
      )}

      {analyticsQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="surface-card h-28 zadna-skeleton" />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <KpiCard
              label={t('governance.kpiRevenue')}
              value={formatDzd(data.revenue_dzd, lang)}
              tone="olive"
              icon={<Banknote className="h-5 w-5" strokeWidth={1.75} />}
            />
            <KpiCard
              label={t('governance.kpiAntigaspi')}
              value={formatDzd(data.antigaspi_discount_total_dzd, lang)}
              tone="terracotta"
              icon={<Percent className="h-5 w-5" strokeWidth={1.75} />}
            />
            <KpiCard
              label={t('governance.kpiOpenAlerts')}
              value={data.low_stock_open_alerts}
              tone="amber"
              icon={<AlertTriangle className="h-5 w-5" strokeWidth={1.75} />}
            />
          </div>

          <section className="surface-card p-5">
            <h2 className="text-base font-bold text-charcoal">{t('governance.ordersByStatus')}</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {STATUS_LIST.map((status) => (
                <div
                  key={status}
                  className="flex flex-col gap-2 rounded-btn border border-olive/10 bg-cream/40 p-3.5"
                >
                  <StatusPill status={status} />
                  <p className="font-sora text-xl font-bold text-charcoal tabular-figures">
                    {data.orders_by_status[status] ?? 0}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="surface-card p-5">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-olive" strokeWidth={1.75} />
              <h2 className="text-base font-bold text-charcoal">{t('governance.topProducts')}</h2>
            </div>

            {data.top_products.length === 0 ? (
              <p className="mt-3 text-sm text-charcoal/70">{t('governance.noTopProducts')}</p>
            ) : (
              <ul className="mt-3 divide-y divide-olive/10">
                {data.top_products.map((prod) => (
                  <li key={prod.product_id} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="font-medium text-charcoal">{prod.name_fr}</span>
                    <span className="font-sora font-bold text-olive tabular-figures">
                      <Ltr>{prod.quantity}</Ltr>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
