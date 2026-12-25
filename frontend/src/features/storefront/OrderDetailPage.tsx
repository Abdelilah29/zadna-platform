import { Link, useNavigate, useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, MapPin, Star } from 'lucide-react';
import { getOrder } from '@/api/orders';
import { rateOrder } from '@/api/governance';
import { ApiClientError, translateApiError } from '@/api/errors';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { Skeleton } from '@/components/ui/Skeleton';
import { StatusPill } from '@/components/ui/StatusPill';
import { useToastStore } from '@/components/ui/toastStore';
import { queryKeys } from '@/api/queryKeys';
import { OrderAmount, SubOrderTracker } from '@/features/storefront/OrderTracking';
import { formatAlgiersDate, type SupportedLang } from '@/lib/format';
import { hasFeature } from '@/lib/env';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/features/auth/authStore';

export function OrderDetailPage() {
  const { orderId = '' } = useParams<{ orderId: string }>();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const pushToast = useToastStore((state) => state.push);
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [rated, setRated] = useState(false);

  const ratingMutation = useMutation({
    mutationFn: () => rateOrder(orderId, { stars, comment: comment.trim() || null }),
    onSuccess: () => {
      setRated(true);
      pushToast({ tone: 'success', title: t('storefront.rateSuccess') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: err instanceof ApiClientError ? err.requestId : null,
      });
    },
  });
  const orderQuery = useQuery({
    queryKey: queryKeys.order(orderId),
    queryFn: () => getOrder(orderId),
    enabled: Boolean(orderId) && user?.role === 'CUSTOMER',
  });

  useEffect(() => {
    if (!user) {
      navigate('/login', {
        replace: true,
        state: { from: { pathname: `/commandes/${orderId}` } },
      });
    }
  }, [navigate, orderId, user]);

  if (!user) return null;
  if (user.role !== 'CUSTOMER') {
    return <ErrorBanner message={t('errors.FORBIDDEN')} requestId={null} />;
  }

  if (orderQuery.isLoading) return <Skeleton className="h-96 w-full" />;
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
        title={t('storefront.orderNotFound')}
        description={t('storefront.orderNotFoundBody')}
      />
    );
  }

  const order = orderQuery.data;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link
        to="/commandes"
        className="inline-flex items-center gap-2 text-sm font-semibold text-olive hover:underline"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
        {t('storefront.backToOrders')}
      </Link>

      <header className="surface-card flex flex-wrap items-start justify-between gap-4 p-5">
        <div>
          <p className="text-xs text-charcoal/60">{t('storefront.orderNumber')}</p>
          <h1 className="mt-1 font-sora text-2xl font-bold text-charcoal">
            <Ltr>{order.order_number}</Ltr>
          </h1>
          <p className="mt-1 text-xs text-charcoal/65">
            {formatAlgiersDate(order.created_at, lang)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <StatusPill status={order.status} />
          <OrderAmount order={order} lang={lang} />
        </div>
      </header>

      {order.delivery_code && (
        <section className="rounded-card border border-amber/35 bg-amber/15 p-5">
          <h2 className="text-sm font-semibold text-charcoal">
            {t('storefront.deliveryCodeLabel')}
          </h2>
          <p className="mt-2 font-sora text-2xl font-bold tracking-[0.2em] text-charcoal">
            <Ltr>{order.delivery_code}</Ltr>
          </p>
          <p className="mt-1 text-xs text-charcoal/75">{t('storefront.deliveryCodeHint')}</p>
        </section>
      )}

      <section className="surface-card p-5">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-olive" />
          <h2 className="font-semibold text-charcoal">{t('storefront.deliveryAddress')}</h2>
        </div>
        <p className="mt-2 text-sm text-charcoal/80">{order.delivery_address}</p>
        <p className="mt-1 text-sm text-charcoal/70" dir="ltr">
          {order.delivery_phone}
        </p>
        {order.customer_note && (
          <p className="mt-2 text-sm text-charcoal/70">{order.customer_note}</p>
        )}
        {order.delivery_agent && (
          <p className="mt-3 text-sm text-charcoal/75">
            {t('storefront.deliveryAgent')}: {order.delivery_agent.full_name}
          </p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-sora text-lg font-bold text-charcoal">
          {t('storefront.orderProgress')}
        </h2>
        {order.sub_orders.map((subOrder) => (
          <SubOrderTracker key={subOrder.id} subOrder={subOrder} />
        ))}
      </section>

      {hasFeature('s13d') && order.status === 'DELIVERED' && (
        <section className="surface-card space-y-3 p-5">
          <h2 className="font-sora text-base font-bold text-charcoal">
            {t('storefront.rateOrderTitle')}
          </h2>
          {rated ? (
            <p className="text-sm font-semibold text-green">{t('storefront.rateSuccess')}</p>
          ) : (
            <>
              <p className="text-xs text-charcoal/70">{t('storefront.rateOrderHint')}</p>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`${n} / 5`}
                    onClick={() => setStars(n)}
                    className="rounded-btn p-1.5 transition hover:bg-cream"
                  >
                    <Star
                      className={cn(
                        'h-6 w-6',
                        n <= stars ? 'fill-amber text-amber' : 'text-charcoal/30',
                      )}
                      strokeWidth={1.75}
                    />
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={t('storefront.rateCommentPlaceholder')}
                className="block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
              <Button
                variant="primary"
                loading={ratingMutation.isPending}
                onClick={() => ratingMutation.mutate()}
              >
                {t('storefront.rateSubmit')}
              </Button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
