import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, PackageCheck } from 'lucide-react';
import type { Order } from '@/api/types';
import { getOrder } from '@/api/orders';
import { ApiClientError, translateApiError } from '@/api/errors';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { Skeleton } from '@/components/ui/Skeleton';
import { queryKeys } from '@/api/queryKeys';
import { formatDzd, type SupportedLang } from '@/lib/format';

export function OrderConfirmationPage() {
  const { orderId = '' } = useParams<{ orderId: string }>();
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const initialOrder = (location.state as { order?: Order } | null)?.order;

  const orderQuery = useQuery({
    queryKey: queryKeys.order(orderId),
    queryFn: () => getOrder(orderId),
    enabled: Boolean(orderId),
    initialData: initialOrder,
  });

  if (orderQuery.isLoading) {
    return <Skeleton className="mx-auto h-96 w-full max-w-2xl" />;
  }
  if (orderQuery.isError) {
    return (
      <ErrorBanner
        message={translateApiError(orderQuery.error)}
        requestId={orderQuery.error instanceof ApiClientError ? orderQuery.error.requestId : null}
        onRetry={() => void orderQuery.refetch()}
      />
    );
  }
  if (!orderQuery.data) {
    return (
      <EmptyState
        icon={<PackageCheck className="h-8 w-8" />}
        title={t('storefront.orderNotFound')}
        description={t('storefront.orderNotFoundBody')}
      />
    );
  }

  const order = orderQuery.data;
  return (
    <section className="relative mx-auto max-w-2xl overflow-hidden rounded-card border border-olive/10 bg-white p-6 text-center shadow-rest md:p-10">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green/15 text-green">
        <CheckCircle2 className="h-10 w-10" strokeWidth={1.75} />
      </div>
      <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-earth">
        {t('storefront.orderConfirmed')}
      </p>
      <h1 className="mt-2 font-sora text-2xl font-bold text-charcoal md:text-3xl">
        {t('storefront.thankYou')}
      </h1>
      <p className="mt-2 text-sm text-charcoal/75">{t('storefront.confirmationBody')}</p>

      <div className="mt-6 rounded-card-compact border border-olive/10 bg-cream/70 p-4">
        <p className="text-xs font-medium text-charcoal/65">{t('storefront.orderNumber')}</p>
        <p className="mt-1 font-sora text-lg font-bold text-charcoal">
          <Ltr>{order.order_number}</Ltr>
        </p>
      </div>

      {order.delivery_code && (
        <div className="mt-4 rounded-card-compact border border-amber/35 bg-amber/15 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-charcoal">
            {t('storefront.deliveryCodeLabel')}
          </p>
          <p className="mt-2 font-sora text-3xl font-bold tracking-[0.25em] text-charcoal">
            <Ltr>{order.delivery_code}</Ltr>
          </p>
          <p className="mt-2 text-xs text-charcoal/75">{t('storefront.deliveryCodeHint')}</p>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between rounded-card-compact border border-olive/10 p-4 text-sm">
        <span className="text-charcoal/70">{t('storefront.total')}</span>
        <span className="font-sora font-bold text-olive">
          <Ltr>{formatDzd(order.total_dzd, lang)}</Ltr>
        </span>
      </div>

      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <Link to="/commandes">
          <Button variant="secondary" className="w-full sm:w-auto">
            {t('storefront.viewOrders')}
          </Button>
        </Link>
        <Link to={`/commandes/${order.id}`}>
          <Button className="w-full sm:w-auto">{t('storefront.trackOrder')}</Button>
        </Link>
        <Link to="/produits">
          <Button variant="secondary" className="w-full sm:w-auto">
            {t('storefront.continueShopping')}
          </Button>
        </Link>
      </div>
    </section>
  );
}
