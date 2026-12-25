import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Package,
  PackageCheck,
  Truck,
  UserCheck,
} from 'lucide-react';
import { getWarehouseAgents, getWarehouseOrders } from '@/api/warehouse';
import { queryKeys } from '@/api/queryKeys';
import { translateApiError } from '@/api/errors';
import { KpiCard } from '@/components/ui/KpiCard';
import { StatusPill } from '@/components/ui/StatusPill';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { Ltr } from '@/components/ui/Ltr';
import { formatDzd, type SupportedLang } from '@/lib/format';

export function WarehouseDashboardPage() {
  const { t, i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const ordersQuery = useQuery({
    queryKey: queryKeys.warehouseOrders({ page: 1, page_size: 50 }),
    queryFn: () => getWarehouseOrders({ page: 1, page_size: 50 }),
  });

  const agentsQuery = useQuery({
    queryKey: queryKeys.warehouseAgents,
    queryFn: getWarehouseAgents,
  });

  const stats = useMemo(() => {
    const orders = ordersQuery.data?.items ?? [];
    const agents = agentsQuery.data ?? [];
    let confirmed = 0;
    let preparing = 0;
    let ready = 0;
    let unassigned = 0;

    for (const order of orders) {
      if (!order.delivery_agent && order.status === 'READY') {
        unassigned += 1;
      }
      for (const so of order.sub_orders) {
        if (so.status === 'CONFIRMED') confirmed += 1;
        else if (so.status === 'PREPARING') preparing += 1;
        else if (so.status === 'READY') ready += 1;
      }
    }

    return {
      confirmed,
      preparing,
      ready,
      unassigned,
      availableAgents: agents.filter((a) => a.is_available).length,
      totalAgents: agents.length,
    };
  }, [ordersQuery.data, agentsQuery.data]);

  const recentOrders = useMemo(
    () => (ordersQuery.data?.items ?? []).slice(0, 5),
    [ordersQuery.data],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">{t('warehouse.dashboardTitle')}</h1>
          <p className="mt-1 text-sm text-charcoal/70">{t('warehouse.dashboardSubtitle')}</p>
        </div>
        <Link
          to="/warehouse/orders"
          className="zadna-btn-motion inline-flex min-h-[42px] items-center gap-2 rounded-btn bg-olive px-4 py-2 text-xs font-semibold text-cream shadow-rest hover:bg-olive/90"
        >
          <ClipboardList className="h-4 w-4" strokeWidth={1.75} />
          <span>{t('warehouse.openOrderBoard')}</span>
          <ArrowRight className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
        </Link>
      </div>

      {ordersQuery.isError && (
        <ErrorBanner
          message={translateApiError(ordersQuery.error)}
          onRetry={() => void ordersQuery.refetch()}
        />
      )}
      {agentsQuery.isError && (
        <ErrorBanner
          message={translateApiError(agentsQuery.error)}
          onRetry={() => void agentsQuery.refetch()}
        />
      )}

      {ordersQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="surface-card p-5">
              <div className="zadna-skeleton h-4 w-24 rounded-md" />
              <div className="zadna-skeleton mt-3 h-8 w-16 rounded-md" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <KpiCard
            label={t('warehouse.kpiConfirmed')}
            value={stats.confirmed}
            tone="olive"
            icon={<CheckCircle2 className="h-5 w-5" strokeWidth={1.75} />}
          />
          <KpiCard
            label={t('warehouse.kpiPreparing')}
            value={stats.preparing}
            tone="amber"
            icon={<Package className="h-5 w-5" strokeWidth={1.75} />}
          />
          <KpiCard
            label={t('warehouse.kpiReady')}
            value={stats.ready}
            tone="green"
            icon={<PackageCheck className="h-5 w-5" strokeWidth={1.75} />}
          />
          <KpiCard
            label={t('warehouse.kpiUnassigned')}
            value={stats.unassigned}
            tone="terracotta"
            icon={<Truck className="h-5 w-5" strokeWidth={1.75} />}
          />
          <KpiCard
            label={t('warehouse.kpiAvailableAgents')}
            value={`${stats.availableAgents}/${stats.totalAgents}`}
            tone="blueslate"
            icon={<UserCheck className="h-5 w-5" strokeWidth={1.75} />}
          />
        </div>
      )}

      <section className="surface-card p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-charcoal">{t('warehouse.recentOrders')}</h2>
          <Link
            to="/warehouse/orders"
            className="text-xs font-semibold text-olive underline underline-offset-4 hover:text-olive/80"
          >
            {t('warehouse.openOrderBoard')}
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<ClipboardList className="h-6 w-6" strokeWidth={1.75} />}
              title={t('warehouse.emptyOrdersTitle')}
              description={t('warehouse.emptyOrdersBody')}
            />
          </div>
        ) : (
          <div className="mt-4 divide-y divide-olive/10">
            {recentOrders.map((order) => (
              <Link
                key={order.id}
                to="/warehouse/orders"
                className="flex flex-col gap-2 py-3 transition hover:bg-cream/40 sm:flex-row sm:items-center sm:justify-between sm:rounded-btn sm:px-2"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-sora text-sm font-bold text-charcoal">
                      <Ltr>{order.order_number}</Ltr>
                    </span>
                    <StatusPill status={order.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-charcoal/70">
                    {order.customer.full_name} ·{' '}
                    {order.delivery_agent
                      ? order.delivery_agent.full_name
                      : t('warehouse.unassignedAgent')}
                  </p>
                </div>
                <div className="text-sm font-bold text-charcoal tabular-figures">
                  {t('warehouse.codLabel')} : {formatDzd(order.total_dzd, lang)}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
