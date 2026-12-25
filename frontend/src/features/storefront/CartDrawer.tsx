import { useMemo } from 'react';
import Decimal from 'decimal.js';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Minus, ShoppingBasket, Trash2 } from 'lucide-react';
import type { Cart, CartItem } from '@/api/types';
import { clearCart, deleteCartItem, getCart, putCartItem } from '@/api/cart';
import { ApiClientError, translateApiError } from '@/api/errors';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { QuantityStepper } from '@/components/ui/QuantityStepper';
import { Skeleton } from '@/components/ui/Skeleton';
import { useCartUiStore } from '@/features/storefront/cartUiStore';
import { useAuthStore } from '@/features/auth/authStore';
import { useWilayaStore } from '@/features/storefront/wilayaStore';
import { queryKeys } from '@/api/queryKeys';
import { formatDzd, type SupportedLang } from '@/lib/format';

function lineTitle(item: CartItem, lang: SupportedLang): string {
  return lang === 'ar' ? item.product.name_ar : item.product.name_fr;
}

export function CartDrawer() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const open = useCartUiStore((state) => state.open);
  const setOpen = useCartUiStore((state) => state.setOpen);
  const user = useAuthStore((state) => state.user);
  const selectedWilayaCode = useWilayaStore((state) => state.wilayaCode);
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const cartQuery = useQuery({
    queryKey: queryKeys.cart,
    queryFn: getCart,
    enabled: open && user?.role === 'CUSTOMER',
  });

  const saveCart = (cart: Cart) => queryClient.setQueryData(queryKeys.cart, cart);
  const updateMutation = useMutation({
    mutationFn: ({ item, quantity }: { item: CartItem; quantity: string }) =>
      putCartItem({
        product_id: item.product.id,
        quantity,
        wilaya_code: cartQuery.data?.wilaya_code ?? selectedWilayaCode,
      }),
    onSuccess: saveCart,
  });
  const removeMutation = useMutation({
    mutationFn: deleteCartItem,
    onSuccess: saveCart,
  });
  const clearMutation = useMutation({
    mutationFn: clearCart,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.cart });
    },
  });

  const cart = cartQuery.data;
  const groupedItems = useMemo(() => {
    const groups = new Map<string, CartItem[]>();
    for (const item of cart?.items ?? []) {
      const supplierId = item.product.supplier.id;
      const items = groups.get(supplierId) ?? [];
      items.push(item);
      groups.set(supplierId, items);
    }
    return Array.from(groups.values());
  }, [cart?.items]);

  const actionError =
    updateMutation.error ?? removeMutation.error ?? clearMutation.error ?? undefined;
  const hasBlockedItems = Boolean(cart?.items.some((item) => item.problem !== null));
  const checkoutAllowed = Boolean(cart?.items.length && !hasBlockedItems);

  return (
    <Drawer
      open={open}
      onClose={() => setOpen(false)}
      width="md"
      title={t('storefront.cartTitle')}
      subtitle={
        cart?.items.length ? t('storefront.cartItems', { count: cart.items.length }) : undefined
      }
      footer={
        cart?.items.length ? (
          <div className="space-y-3">
            <div className="flex justify-between text-sm text-charcoal/75">
              <span>{t('storefront.subtotal')}</span>
              <Ltr>{formatDzd(cart.subtotal_dzd, lang)}</Ltr>
            </div>
            {new Decimal(cart.discount_total_dzd).gt(0) && (
              <div className="flex justify-between text-sm font-medium text-terracotta">
                <span>{t('storefront.discount')}</span>
                <Ltr>-{formatDzd(cart.discount_total_dzd, lang)}</Ltr>
              </div>
            )}
            <div className="flex justify-between text-sm text-charcoal/75">
              <span>{t('storefront.deliveryFee')}</span>
              <Ltr>{formatDzd(cart.delivery_fee_dzd, lang)}</Ltr>
            </div>
            <div className="flex justify-between border-t border-olive/15 pt-3 font-sora text-lg font-bold text-charcoal">
              <span>{t('storefront.total')}</span>
              <Ltr>{formatDzd(cart.total_dzd, lang)}</Ltr>
            </div>
            <Button
              className="w-full"
              size="lg"
              disabled={!checkoutAllowed}
              onClick={() => {
                setOpen(false);
                navigate('/checkout');
              }}
            >
              {t('storefront.continueToCheckout')}
            </Button>
          </div>
        ) : undefined
      }
    >
      {cartQuery.isLoading ? (
        <div className="space-y-4" aria-label={t('common.loading')}>
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : cartQuery.isError ? (
        <ErrorBanner
          message={translateApiError(cartQuery.error)}
          requestId={cartQuery.error instanceof ApiClientError ? cartQuery.error.requestId : null}
          onRetry={() => void cartQuery.refetch()}
        />
      ) : !cart?.items.length ? (
        <EmptyState
          icon={<ShoppingBasket className="h-8 w-8" strokeWidth={1.75} />}
          title={t('storefront.emptyCartTitle')}
          description={t('storefront.emptyCartBody')}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setOpen(false);
                navigate('/produits');
              }}
            >
              {t('storefront.exploreCatalog')}
            </Button>
          }
        />
      ) : (
        <div className="space-y-5">
          {actionError && (
            <ErrorBanner
              message={translateApiError(actionError)}
              requestId={actionError instanceof ApiClientError ? actionError.requestId : null}
            />
          )}

          {hasBlockedItems && (
            <div
              role="alert"
              className="flex gap-2 rounded-btn border border-terracotta/25 bg-terracotta/10 p-3 text-sm text-charcoal"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
              <p>{t('storefront.cartBlockedItems')}</p>
            </div>
          )}

          {groupedItems.map((items) => (
            <section key={items[0].product.supplier.id} className="space-y-3">
              <h3 className="border-b border-olive/10 pb-2 text-sm font-semibold text-olive">
                {lang === 'ar'
                  ? items[0].product.supplier.farm_name_ar
                  : items[0].product.supplier.farm_name_fr}
              </h3>
              {items.map((item) => (
                <article
                  key={item.product.id}
                  className="rounded-card-compact border border-olive/10 bg-white p-3"
                >
                  <div className="flex gap-3">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-btn bg-cream">
                      {item.product.image_url ? (
                        <img
                          src={item.product.image_url}
                          width={800}
                          height={600}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ShoppingBasket className="h-6 w-6 text-olive/55" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="line-clamp-2 text-sm font-semibold text-charcoal">
                        {lineTitle(item, lang)}
                      </h4>
                      <p className="mt-1 text-xs text-charcoal/65">
                        <Ltr>
                          {formatDzd(item.effective_price_dzd, lang)}
                          {item.product.unit_type === 'WEIGHT_KG' ? ' / kg' : ''}
                        </Ltr>
                      </p>
                      <p className="mt-1 font-sora text-sm font-bold text-olive">
                        <Ltr>{formatDzd(item.line_total, lang)}</Ltr>
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={t('storefront.removeItem', { name: lineTitle(item, lang) })}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn text-charcoal/65 hover:bg-terracotta/10 hover:text-terracotta"
                      disabled={removeMutation.isPending}
                      onClick={() => removeMutation.mutate(item.product.id)}
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                  {item.problem && (
                    <p className="mt-3 rounded-btn bg-terracotta/10 px-3 py-2 text-xs font-medium text-charcoal">
                      {item.problem === 'INSUFFICIENT_STOCK'
                        ? t('storefront.itemInsufficientStock', {
                            available: item.product.available_qty,
                          })
                        : t('storefront.itemUnavailable')}
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className="text-xs text-charcoal/65">{t('storefront.quantity')}</span>
                    <QuantityStepper
                      value={item.quantity}
                      onChange={(quantity) => updateMutation.mutate({ item, quantity })}
                      unitType={item.product.unit_type}
                      qtyStep={item.product.qty_step}
                      minOrderQty={item.product.min_order_qty}
                      maxQty={item.product.available_qty}
                      disabled={updateMutation.isPending}
                    />
                  </div>
                </article>
              ))}
            </section>
          ))}

          <div className="flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              loading={clearMutation.isPending}
              icon={<Minus className="h-4 w-4" />}
              onClick={() => clearMutation.mutate()}
            >
              {t('storefront.clearCart')}
            </Button>
          </div>
          <p className="text-xs leading-relaxed text-charcoal/60">
            {t('storefront.noStockReservation')}
          </p>
        </div>
      )}
    </Drawer>
  );
}
