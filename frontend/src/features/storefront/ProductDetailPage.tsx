import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Decimal from 'decimal.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Leaf, ShoppingBasket, Sprout } from 'lucide-react';
import { clearCart, getCart, putCartItem } from '@/api/cart';
import type { Cart } from '@/api/types';
import { getProductAlternatives, getProductDetail } from '@/api/catalog';
import { queryKeys } from '@/api/queryKeys';
import { ApiClientError, isApiClientError, translateApiError } from '@/api/errors';
import { AntiGaspiBadge, OriginBadge, UnitChip } from '@/components/ui/Badges';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { Modal } from '@/components/ui/Modal';
import { QuantityStepper } from '@/components/ui/QuantityStepper';
import { Skeleton } from '@/components/ui/Skeleton';
import { StatusPill } from '@/components/ui/StatusPill';
import { useToastStore } from '@/components/ui/toastStore';
import { useAuthStore } from '@/features/auth/authStore';
import { useCartUiStore } from '@/features/storefront/cartUiStore';
import { ProductCard } from '@/features/storefront/ProductCard';
import { useWilayaStore } from '@/features/storefront/wilayaStore';
import { hasFeature } from '@/lib/env';
import { formatDzd, type SupportedLang } from '@/lib/format';
import { formatQuantity } from '@/lib/quantity';

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const wilayaCode = useWilayaStore((s) => s.wilayaCode);
  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.push);
  const setCartOpen = useCartUiStore((s) => s.setOpen);
  const [confirmClearCart, setConfirmClearCart] = useState(false);

  const productQuery = useQuery({
    queryKey: queryKeys.product(id ?? '', wilayaCode),
    queryFn: () => getProductDetail(id ?? '', wilayaCode),
    enabled: Boolean(id),
  });

  const product = productQuery.data;
  const [quantity, setQuantity] = useState('1');

  useEffect(() => {
    if (product) {
      setQuantity(product.min_order_qty);
    }
  }, [product]);

  const alternativesQuery = useQuery({
    queryKey: queryKeys.alternatives(id ?? '', wilayaCode),
    queryFn: () => getProductAlternatives(id ?? '', wilayaCode),
    enabled: Boolean(id && product?.availability === 'UNAVAILABLE' && hasFeature('s13a')),
  });

  const addToCartMutation = useMutation({
    mutationFn: async ({ clearExisting }: { clearExisting: boolean }) => {
      if (!product) throw new Error('Product is not available');
      let cart = await queryClient.fetchQuery({
        queryKey: queryKeys.cart,
        queryFn: getCart,
      });
      if (clearExisting && cart.items.length > 0) {
        await clearCart();
        cart = await queryClient.fetchQuery({
          queryKey: queryKeys.cart,
          queryFn: getCart,
          staleTime: 0,
        });
      }
      const existing = cart.items.find((item) => item.product.id === product.id);
      const requestedQuantity = existing
        ? new Decimal(existing.quantity).plus(quantity).toString()
        : quantity;
      return putCartItem({
        product_id: product.id,
        quantity: requestedQuantity,
        wilaya_code: wilayaCode,
      });
    },
    onSuccess: async (cart: Cart) => {
      setConfirmClearCart(false);
      queryClient.setQueryData(queryKeys.cart, cart);
      setCartOpen(true);
      pushToast({ tone: 'success', title: t('storefront.addedToCart') });
    },
    onError: (error) => {
      if (error instanceof ApiClientError && error.code === 'CART_WILAYA_MISMATCH') {
        setConfirmClearCart(true);
        return;
      }
      pushToast({
        tone: 'error',
        title: translateApiError(error),
        requestId: error instanceof ApiClientError ? error.requestId : null,
      });
    },
  });

  const handleAddToCart = () => {
    if (!user) {
      navigate('/login', { state: { from: location } });
      return;
    }
    if (user.role !== 'CUSTOMER') {
      pushToast({ tone: 'error', title: t('errors.FORBIDDEN') });
      return;
    }
    addToCartMutation.mutate({ clearExisting: false });
  };

  if (productQuery.isLoading) {
    return (
      <div className="grid gap-6 md:grid-cols-2">
        <Skeleton className="aspect-[4/3] w-full rounded-card" />
        <div className="space-y-4">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  if (productQuery.isError || !product) {
    return (
      <div className="space-y-4">
        <ErrorBanner
          message={translateApiError(productQuery.error)}
          requestId={isApiClientError(productQuery.error) ? productQuery.error.requestId : null}
          onRetry={() => void productQuery.refetch()}
        />
        <Link
          to="/produits"
          className="inline-flex items-center gap-2 text-sm font-semibold text-olive"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
          <span>{t('common.back')}</span>
        </Link>
      </div>
    );
  }

  const title = lang === 'ar' ? product.name_ar : product.name_fr;
  const secondaryTitle = lang === 'ar' ? product.name_fr : product.name_ar;
  const supplierName =
    lang === 'ar' ? product.supplier.farm_name_ar : product.supplier.farm_name_fr;

  const pillStatus =
    product.availability === 'COMING_SOON'
      ? 'COMING_SOON'
      : product.availability === 'UNAVAILABLE'
        ? 'UNAVAILABLE'
        : product.stock_status;

  return (
    <div className="space-y-8">
      <Link
        to="/produits"
        className="inline-flex items-center gap-2 text-sm font-semibold text-olive hover:underline"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
        <span>{t('storefront.navCatalog')}</span>
      </Link>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Image / visual */}
        <div className="surface-card overflow-hidden p-4">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-card-compact bg-cream">
            {product.image_url ? (
              <img
                src={product.image_url}
                width={800}
                height={600}
                alt={title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-cream to-olive/10 text-olive/70">
                <Sprout className="h-16 w-16" strokeWidth={1.4} />
                <span className="mt-2 text-xs font-medium text-charcoal/70">
                  {lang === 'ar' ? product.category.name_ar : product.category.name_fr}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Details & Action */}
        <div className="surface-card flex flex-col justify-between p-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status={pillStatus} />
              {product.is_in_season && (
                <span className="inline-flex items-center gap-1 rounded-full bg-green/15 px-2.5 py-0.5 text-xs font-semibold text-charcoal">
                  <Leaf className="h-3.5 w-3.5 text-green" strokeWidth={1.75} />
                  <span>{t('storefront.inSeasonBadge')}</span>
                </span>
              )}
              <UnitChip unitType={product.unit_type} />
            </div>

            <div>
              <h1 className="text-2xl font-bold text-charcoal md:text-3xl">{title}</h1>
              <p className="mt-1 text-sm text-charcoal/65">{secondaryTitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-charcoal/70">{t('storefront.producerLabel')}:</span>
              <OriginBadge wilayaName={supplierName} wilayaCode={product.supplier.wilaya_code} />
            </div>

            <div className="rounded-card-compact border border-olive/10 bg-cream/60 p-4">
              {product.antigaspi_active && (
                <div className="mb-2">
                  <AntiGaspiBadge
                    discountPct={product.antigaspi_discount_pct}
                    basePriceDzd={product.base_price_dzd}
                  />
                </div>
              )}
              <div className="flex items-baseline gap-2">
                <span className="font-sora text-3xl font-bold text-olive">
                  <Ltr>{formatDzd(product.effective_price_dzd, lang)}</Ltr>
                </span>
                {product.unit_type === 'WEIGHT_KG' && (
                  <span className="text-sm text-charcoal/65">
                    <Ltr>/ kg</Ltr>
                  </span>
                )}
              </div>
              {product.availability === 'IN_STOCK' && (
                <p className="mt-1 text-xs font-medium text-charcoal/70">
                  {t('storefront.availableInStock', {
                    qty: `${formatQuantity(product.available_qty, product.unit_type)} ${
                      product.unit_type === 'WEIGHT_KG' ? 'kg' : ''
                    }`,
                  })}
                </p>
              )}
            </div>
          </div>

          <div className="mt-6 border-t border-olive/10 pt-5">
            {product.availability === 'IN_STOCK' ? (
              <div className="flex flex-wrap items-center gap-3">
                <QuantityStepper
                  value={quantity}
                  onChange={setQuantity}
                  unitType={product.unit_type}
                  qtyStep={product.qty_step}
                  minOrderQty={product.min_order_qty}
                  maxQty={product.available_qty}
                />
                <Button
                  variant="primary"
                  size="lg"
                  onClick={handleAddToCart}
                  loading={addToCartMutation.isPending}
                  className="flex-1"
                  icon={<ShoppingBasket className="h-4 w-4" strokeWidth={1.75} />}
                >
                  {user ? t('storefront.addToCart') : t('storefront.loginToOrder')}
                </Button>
              </div>
            ) : product.availability === 'COMING_SOON' ? (
              <div className="rounded-btn border border-amber/35 bg-amber/15 px-4 py-3 text-sm font-semibold text-charcoal">
                {t('storefront.comingSoonBadge')}
              </div>
            ) : (
              <div className="rounded-btn border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-sm font-semibold text-charcoal">
                {t('storefront.unavailableBadge')}
              </div>
            )}
          </div>
        </div>
      </div>

      {addToCartMutation.error &&
        !(
          addToCartMutation.error instanceof ApiClientError &&
          addToCartMutation.error.code === 'CART_WILAYA_MISMATCH'
        ) && (
          <ErrorBanner
            message={translateApiError(addToCartMutation.error)}
            requestId={
              addToCartMutation.error instanceof ApiClientError
                ? addToCartMutation.error.requestId
                : null
            }
          />
        )}

      <Modal
        open={confirmClearCart}
        onClose={() => setConfirmClearCart(false)}
        title={t('storefront.replaceCartTitle')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmClearCart(false)}>
              {t('common.back')}
            </Button>
            <Button
              variant="destructive"
              loading={addToCartMutation.isPending}
              onClick={() => addToCartMutation.mutate({ clearExisting: true })}
            >
              {t('storefront.replaceCartConfirm')}
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-charcoal/80">
          {t('storefront.replaceCartBody')}
        </p>
      </Modal>

      {/* Alternatives (s13a) when UNAVAILABLE */}
      {product.availability === 'UNAVAILABLE' && hasFeature('s13a') && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-charcoal">{t('storefront.alternativesTitle')}</h2>
          {alternativesQuery.isLoading ? (
            <div role="status" aria-label={t('storefront.alternativesLoading')}>
              <span className="sr-only">{t('storefront.alternativesLoading')}</span>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 2 }).map((_, index) => (
                  <Skeleton key={index} className="h-64 w-full rounded-card" />
                ))}
              </div>
            </div>
          ) : alternativesQuery.isError ? (
            <ErrorBanner
              message={translateApiError(alternativesQuery.error)}
              requestId={
                isApiClientError(alternativesQuery.error) ? alternativesQuery.error.requestId : null
              }
              onRetry={() => void alternativesQuery.refetch()}
            />
          ) : (alternativesQuery.data?.items.length ?? 0) > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {alternativesQuery.data?.items.map((alt) => (
                <ProductCard key={alt.id} product={alt} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-charcoal/70">{t('storefront.alternativesEmpty')}</p>
          )}
        </section>
      )}
    </div>
  );
}
