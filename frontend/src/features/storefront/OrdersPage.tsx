import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ClipboardList, PackageCheck } from 'lucide-react';
import { getMyOrders } from '@/api/orders';
import { ApiClientError, translateApiError } from '@/api/errors';
import type { OrderStatus } from '@/api/types';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { Skeleton } from '@/components/ui/Skeleton';
import { StatusPill } from '@/components/ui/StatusPill';
import { queryKeys } from '@/api/queryKeys';
import { OrderAmount, SubOrderTracker } from '@/features/storefront/OrderTracking';
import { formatAlgiersDate, type SupportedLang } from '@/lib/format';
import { useAuthStore } from '@/features/auth/authStore';

const FILTERS: Array<{ value: OrderStatus | ''; key: string }> = [
  { value: '', key: 'all' },
  { value: 'PENDING', key: 'PENDING' },
  { value: 'CONFIRMED', key: 'CONFIRMED' },
  { value: 'PREPARING', key: 'PREPARING' },
  { value: 'READY', key: 'READY' },
  { value: 'OUT_FOR_DELIVERY', key: 'OUT_FOR_DELIVERY' },
  { value: 'DELIVERED', key: 'DELIVERED' },
  { value: 'CANCELLED', key: 'CANCELLED' },
];

export function OrdersPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [page, setPage] = useState(1);
  const ordersQuery = useQuery({
    queryKey: queryKeys.orders({ status, page }),
    queryFn: () => getMyOrders({ status: status || undefined, page }),
    enabled: user?.role === 'CUSTOMER',
  });

  useEffect(() => {
    if (!user) navigate('/login', { replace: true, state: { from: { pathname: '/commandes' } } });
  }, [navigate, user]);

  if (!user) return null;
  if (user.role !== 'CUSTOMER') {
    return <ErrorBanner message={t('errors.FORBIDDEN')} requestId={null} />;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-earth">
            {t('storefront.customerArea')}
          </p>
          <h1 className="mt-1 font-sora text-2xl font-bold text-charcoal md:text-3xl">
            {t('storefront.ordersTitle')}
          </h1>
        </div>
        <label className="text-sm">
          <span className="sr-only">{t('storefront.filterOrders')}</span>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as OrderStatus | '');
              setPage(1);
            }}
            className="rounded-btn border border-olive/20 bg-white px-3 py-2.5 text-sm"
          >
            {FILTERS.map((filter) => (
              <option key={filter.key} value={filter.value}>
                {filter.value ? t(`common.status.${filter.value}`) : t('storefront.allOrders')}
              </option>
            ))}
          </select>
        </label>
      </header>

      {ordersQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : ordersQuery.isError ? (
        <ErrorBanner
          message={translateApiError(ordersQuery.error)}
          requestId={
            ordersQuery.error instanceof ApiClientError ? ordersQuery.error.requestId : null
          }
          onRetry={() => void ordersQuery.refetch()}
        />
      ) : !ordersQuery.data || !ordersQuery.data.items.length ? (
        <EmptyState
          icon={<ClipboardList className="h-8 w-8" strokeWidth={1.75} />}
          title={t('storefront.noOrdersTitle')}
          description={t('storefront.noOrdersBody')}
        />
      ) : (
        <div className="space-y-4">
          {ordersQuery.data.items.map((order) => (
            <article key={order.id} className="surface-card space-y-4 p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-btn bg-olive/10 text-olive">
                    <PackageCheck className="h-5 w-5" strokeWidth={1.75} />
                  </span>
                  <div>
                    <Link
                      to={`/commandes/${order.id}`}
                      className="font-sora font-bold text-olive hover:underline"
                    >
                      <Ltr>{order.order_number}</Ltr>
                    </Link>
                    <p className="mt-1 text-xs text-charcoal/65">
                      {formatAlgiersDate(order.created_at, lang)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <StatusPill status={order.status} />
                  <OrderAmount order={order} lang={lang} />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {order.sub_orders.map((subOrder) => (
                  <SubOrderTracker key={subOrder.id} subOrder={subOrder} />
                ))}
              </div>
            </article>
          ))}
          {ordersQuery.data.total > ordersQuery.data.page_size && (
            <div className="flex items-center justify-between gap-3">
              <Button
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                {t('storefront.previousPage')}
              </Button>
              <span className="text-xs text-charcoal/65">
                {t('storefront.pageOf', {
                  page: ordersQuery.data.page,
                  pages: Math.ceil(ordersQuery.data.total / ordersQuery.data.page_size),
                })}
              </span>
              <Button
                variant="secondary"
                disabled={page >= Math.ceil(ordersQuery.data.total / ordersQuery.data.page_size)}
                onClick={() => setPage((current) => current + 1)}
              >
                {t('storefront.nextPage')}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
