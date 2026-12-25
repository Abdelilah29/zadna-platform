import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  Clock,
  Package,
  PackageCheck,
} from 'lucide-react';
import { getSupplierDashboard, getSupplierSubOrders } from '@/api/supplier';
import { queryKeys } from '@/api/queryKeys';
import { translateApiError } from '@/api/errors';
import { KpiCard } from '@/components/ui/KpiCard';
import { StatusPill } from '@/components/ui/StatusPill';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { Ltr } from '@/components/ui/Ltr';
import { formatAlgiersDate, formatDzd, type SupportedLang } from '@/lib/format';
import type { SubOrderStatus } from '@/api/types';

const SUB_ORDER_STATUSES: SubOrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'REJECTED',
  'CANCELLED',
];

export function SupplierDashboardPage() {
  const { t, i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const dashboardQuery = useQuery({
    queryKey: queryKeys.supplierDashboard,
    queryFn: getSupplierDashboard,
  });

  const recentOrdersQuery = useQuery({
    queryKey: queryKeys.supplierSubOrders({ page: 1, page_size: 5 }),
    queryFn: () => getSupplierSubOrders({ page: 1, page_size: 5 }),
  });

  const dashboard = dashboardQuery.data;
  const recentOrders = recentOrdersQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">{t('supplier.dashboardTitle')}</h1>
          <p className="mt-1 text-sm text-charcoal/70">{t('supplier.dashboardSubtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/supplier/products"
            className="zadna-btn-motion inline-flex min-h-[40px] items-center gap-2 rounded-btn border border-olive/25 bg-white px-4 py-2 text-xs font-semibold text-olive shadow-rest hover:border-olive/50"
          >
            <Package className="h-4 w-4" strokeWidth={1.75} />
            <span>{t('supplier.manageProducts')}</span>
          </Link>
          <Link
            to="/supplier/sub-orders"
            className="zadna-btn-motion inline-flex min-h-[40px] items-center gap-2 rounded-btn bg-olive px-4 py-2 text-xs font-semibold text-cream shadow-rest hover:bg-olive/90"
          >
            <span>{t('supplier.viewAllSubOrders')}</span>
            <ArrowRight className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
          </Link>
        </div>
      </div>

      {dashboardQuery.isError && (
        <ErrorBanner
          message={translateApiError(dashboardQuery.error)}
          onRetry={() => void dashboardQuery.refetch()}
        />
      )}

      {dashboardQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="surface-card p-5">
              <div className="zadna-skeleton h-4 w-28 rounded-md" />
              <div className="zadna-skeleton mt-3 h-8 w-20 rounded-md" />
            </div>
          ))}
        </div>
      ) : dashboard ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={t('supplier.kpiTotalProducts')}
              value={dashboard.products_total}
              tone="olive"
              icon={<Package className="h-5 w-5" strokeWidth={1.75} />}
            />
            <KpiCard
              label={t('supplier.kpiActiveProducts')}
              value={dashboard.products_active}
              tone="green"
              icon={<CheckCircle2 className="h-5 w-5" strokeWidth={1.75} />}
            />
            <KpiCard
              label={t('supplier.kpiPendingSubOrders')}
              value={dashboard.sub_orders.PENDING}
              tone="amber"
              icon={<Clock className="h-5 w-5" strokeWidth={1.75} />}
            />
            <KpiCard
              label={t('supplier.kpiDeliveredRevenue')}
              value={formatDzd(dashboard.revenue_delivered_dzd, lang)}
              tone="blueslate"
              icon={<Banknote className="h-5 w-5" strokeWidth={1.75} />}
            />
          </div>

          <section className="surface-card p-5">
            <h2 className="text-base font-bold text-charcoal">
              {t('supplier.subOrdersByStatus')}
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {SUB_ORDER_STATUSES.map((status) => (
                <Link
                  key={status}
                  to={`/supplier/sub-orders?status=${status}`}
                  className="flex flex-col gap-2 rounded-btn border border-olive/10 bg-cream/40 p-3.5 transition hover:border-olive/30 hover:bg-cream/80"
                >
                  <StatusPill status={status} />
                  <p className="font-sora text-xl font-bold text-charcoal tabular-figures">
                    {dashboard.sub_orders[status] ?? 0}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        </>
      ) : null}

      <section className="surface-card p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-charcoal">{t('supplier.recentSubOrders')}</h2>
          <Link
            to="/supplier/sub-orders"
            className="text-xs font-semibold text-olive underline underline-offset-4 hover:text-olive/80"
          >
            {t('supplier.viewAllSubOrders')}
          </Link>
        </div>

        {recentOrdersQuery.isError ? (
          <div className="mt-4">
            <ErrorBanner
              message={translateApiError(recentOrdersQuery.error)}
              onRetry={() => void recentOrdersQuery.refetch()}
            />
          </div>
        ) : recentOrdersQuery.isLoading ? (
          <div className="mt-4 space-y-2.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="zadna-skeleton h-12 w-full rounded-btn" />
            ))}
          </div>
        ) : recentOrders.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<PackageCheck className="h-6 w-6" strokeWidth={1.75} />}
              title={t('supplier.emptySubOrdersTitle')}
              description={t('supplier.emptySubOrdersBody')}
            />
          </div>
        ) : (
          <div className="mt-4 divide-y divide-olive/10">
            {recentOrders.map((so) => (
              <Link
                key={so.id}
                to="/supplier/sub-orders"
                className="flex flex-col gap-2 py-3 transition hover:bg-cream/40 sm:flex-row sm:items-center sm:justify-between sm:px-2 sm:rounded-btn"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-sora text-sm font-bold text-charcoal">
                      <Ltr>{so.sub_order_number}</Ltr>
                    </span>
                    <StatusPill status={so.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-charcoal/70">
                    {so.customer.full_name} ·{' '}
                    <Ltr>{formatAlgiersDate(so.created_at, lang)}</Ltr>
                  </p>
                </div>
                <div className="text-sm font-bold text-charcoal tabular-figures">
                  {formatDzd(so.total_dzd, lang)}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
