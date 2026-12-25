import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { ArrowLeft, MapPin, ShoppingBasket } from 'lucide-react';
import { createAddress, getAddresses } from '@/api/addresses';
import { getCart } from '@/api/cart';
import { createOrder } from '@/api/orders';
import { ApiClientError, translateApiError } from '@/api/errors';
import type { Address, Cart, CreateAddressRequest, CreateOrderRequest } from '@/api/types';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { Skeleton } from '@/components/ui/Skeleton';
import { queryKeys } from '@/api/queryKeys';
import { useAuthStore } from '@/features/auth/authStore';
import { useCartUiStore } from '@/features/storefront/cartUiStore';
import { useWilayaStore } from '@/features/storefront/wilayaStore';
import { hasFeature } from '@/lib/env';
import { formatDzd, type SupportedLang } from '@/lib/format';
import { useToastStore } from '@/components/ui/toastStore';

const checkoutSchema = z
  .object({
    address_id: z.string(),
    delivery_address: z.string(),
    delivery_phone: z.string().trim().min(1),
    customer_note: z.string(),
  })
  .superRefine((values, context) => {
    if (!values.address_id && !values.delivery_address.trim()) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['delivery_address'],
        message: 'required',
      });
    }
  });

type CheckoutValues = z.infer<typeof checkoutSchema>;

export function CheckoutPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const selectedWilayaCode = useWilayaStore((state) => state.wilayaCode);
  const setWilayaCode = useWilayaStore((state) => state.setWilayaCode);
  const setCartOpen = useCartUiStore((state) => state.setOpen);
  const pushToast = useToastStore((state) => state.push);
  const [addressLabel, setAddressLabel] = useState('');
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const cartQuery = useQuery({
    queryKey: queryKeys.cart,
    queryFn: getCart,
    enabled: user?.role === 'CUSTOMER',
  });
  const addressesQuery = useQuery({
    queryKey: queryKeys.addresses,
    queryFn: getAddresses,
    enabled: user?.role === 'CUSTOMER' && hasFeature('s13c'),
  });

  const {
    register,
    handleSubmit,
    watch,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      address_id: '',
      delivery_address: '',
      delivery_phone: user?.phone ?? '',
      customer_note: '',
    },
  });
  const addressId = watch('address_id');
  const selectedAddress = addressesQuery.data?.find(
    (address) => address.id === addressId && address.wilaya_code === cartQuery.data?.wilaya_code,
  );
  const keyForAttempt = useRef<{ signature: string; key: string } | null>(null);

  useEffect(() => {
    if (selectedAddress) {
      setValue('delivery_phone', selectedAddress.phone, { shouldValidate: true });
    }
  }, [selectedAddress, setValue]);

  const orderMutation = useMutation({
    mutationFn: ({ body, key }: { body: CreateOrderRequest; key: string }) =>
      createOrder(body, key),
    onSuccess: async (result) => {
      keyForAttempt.current = null;
      queryClient.setQueryData(queryKeys.cart, emptyCart());
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.cart }),
        queryClient.invalidateQueries({ queryKey: queryKeys.orders() }),
      ]);
      navigate(`/commande/${result.order.id}/confirmation`, {
        replace: true,
        state: { order: result.order },
      });
    },
    onError: async (error) => {
      if (error instanceof ApiClientError && error.code === 'INSUFFICIENT_STOCK') {
        await queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      }
    },
  });

  const saveAddressMutation = useMutation({
    mutationFn: (body: CreateAddressRequest) => createAddress(body),
    onSuccess: async (address) => {
      queryClient.setQueryData<Address[]>(queryKeys.addresses, (current = []) => [
        ...current,
        address,
      ]);
      setValue('address_id', address.id, { shouldValidate: true });
      setValue('delivery_address', '');
      setAddressLabel('');
      pushToast({ tone: 'success', title: t('storefront.addressSaved') });
    },
    onError: (error) => {
      pushToast({
        tone: 'error',
        title: translateApiError(error),
        requestId: error instanceof ApiClientError ? error.requestId : null,
      });
    },
  });

  useEffect(() => {
    if (user?.role === 'CUSTOMER') return;
    if (!user) {
      navigate('/login', {
        replace: true,
        state: {
          from: {
            pathname: location.pathname,
            search: location.search,
            hash: location.hash,
          },
        },
      });
    }
  }, [location.hash, location.pathname, location.search, navigate, user]);

  const onSubmit = handleSubmit((values) => {
    const body: CreateOrderRequest = {
      payment_method: 'COD',
      address_id: values.address_id || null,
      delivery_address: values.address_id ? null : values.delivery_address.trim(),
      delivery_phone: values.delivery_phone.trim(),
      customer_note: values.customer_note.trim() || null,
    };
    const signature = JSON.stringify(body);
    if (!keyForAttempt.current || keyForAttempt.current.signature !== signature) {
      keyForAttempt.current = { signature, key: crypto.randomUUID() };
    }
    orderMutation.mutate({ body, key: keyForAttempt.current.key });
  });

  const handleSaveAddress = () => {
    const values = getValues();
    const wilayaCode = cartQuery.data?.wilaya_code;
    const label = addressLabel.trim();
    const address = values.delivery_address.trim();
    const phone = values.delivery_phone.trim();
    if (!label || !address || !phone || wilayaCode === null || wilayaCode === undefined) {
      pushToast({ tone: 'error', title: t('storefront.addressSaveNeedsFields') });
      return;
    }

    saveAddressMutation.mutate({
      label,
      wilaya_code: wilayaCode,
      address,
      phone,
    });
  };

  if (user && user.role !== 'CUSTOMER') {
    return <ErrorBanner message={t('errors.FORBIDDEN')} requestId={null} />;
  }

  if (!user) return null;

  if (cartQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-5">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (cartQuery.isError) {
    return (
      <ErrorBanner
        message={translateApiError(cartQuery.error)}
        requestId={cartQuery.error instanceof ApiClientError ? cartQuery.error.requestId : null}
        onRetry={() => void cartQuery.refetch()}
      />
    );
  }

  const cart = cartQuery.data;
  if (!cart?.items.length) {
    return (
      <EmptyState
        icon={<ShoppingBasket className="h-8 w-8" strokeWidth={1.75} />}
        title={t('storefront.emptyCartTitle')}
        description={t('storefront.emptyCartBody')}
        action={
          <Link className="text-sm font-semibold text-olive underline" to="/produits">
            {t('storefront.exploreCatalog')}
          </Link>
        }
      />
    );
  }

  const mismatch = cart.wilaya_code !== null && cart.wilaya_code !== selectedWilayaCode;
  const blocked = cart.items.some((item) => item.problem !== null);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm font-semibold text-olive hover:underline"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
        {t('common.back')}
      </Link>
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-earth">
          {t('storefront.checkoutEyebrow')}
        </p>
        <h1 className="mt-1 font-sora text-2xl font-bold text-charcoal md:text-3xl">
          {t('storefront.checkoutTitle')}
        </h1>
      </header>

      {mismatch && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-btn border border-amber/35 bg-amber/15 p-3 text-sm text-charcoal"
        >
          <span>{t('storefront.checkoutWilayaMismatch', { code: cart.wilaya_code })}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              if (cart.wilaya_code !== null) setWilayaCode(cart.wilaya_code);
            }}
          >
            {t('storefront.useCartWilaya')}
          </Button>
        </div>
      )}
      {blocked && (
        <ErrorBanner
          message={t('storefront.cartBlockedItems')}
          requestId={null}
          onRetry={() => {
            setCartOpen(true);
            navigate('/');
          }}
        />
      )}
      {orderMutation.error && (
        <ErrorBanner
          message={translateApiError(orderMutation.error)}
          requestId={
            orderMutation.error instanceof ApiClientError ? orderMutation.error.requestId : null
          }
          onRetry={() => void onSubmit()}
        />
      )}
      {addressesQuery.isError && (
        <ErrorBanner
          message={translateApiError(addressesQuery.error)}
          requestId={
            addressesQuery.error instanceof ApiClientError ? addressesQuery.error.requestId : null
          }
          onRetry={() => void addressesQuery.refetch()}
        />
      )}

      <form
        onSubmit={(event) => void onSubmit(event)}
        className="grid gap-6 lg:grid-cols-[1fr_340px]"
      >
        <section className="surface-card space-y-5 p-5 md:p-6">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-olive" strokeWidth={1.75} />
            <h2 className="text-lg font-bold text-charcoal">{t('storefront.deliveryAddress')}</h2>
          </div>

          {hasFeature('s13c') &&
            (addressesQuery.data?.some((address) => address.wilaya_code === cart.wilaya_code) ??
              false) && (
              <div>
                <label htmlFor="address_id" className="block text-sm font-medium text-charcoal">
                  {t('storefront.savedAddress')}
                </label>
                <select
                  id="address_id"
                  {...register('address_id')}
                  className="mt-1.5 w-full rounded-btn border border-olive/20 bg-white px-3.5 py-3 text-sm"
                >
                  <option value="">{t('storefront.enterAnotherAddress')}</option>
                  {addressesQuery.data
                    ?.filter((address) => address.wilaya_code === cart.wilaya_code)
                    .map((address) => (
                      <option key={address.id} value={address.id}>
                        {address.label} — {address.address} ({address.wilaya_code})
                      </option>
                    ))}
                </select>
              </div>
            )}

          {!selectedAddress && (
            <div>
              <label htmlFor="delivery_address" className="block text-sm font-medium text-charcoal">
                {t('storefront.address')}
              </label>
              <textarea
                id="delivery_address"
                rows={3}
                {...register('delivery_address')}
                aria-invalid={Boolean(errors.delivery_address)}
                className="mt-1.5 w-full rounded-btn border border-olive/20 bg-white px-3.5 py-3 text-sm"
              />
              {errors.delivery_address && (
                <p className="mt-1 text-xs text-terracotta">{t('storefront.addressRequired')}</p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="delivery_phone" className="block text-sm font-medium text-charcoal">
              {t('storefront.phone')}
            </label>
            <input
              id="delivery_phone"
              type="tel"
              dir="ltr"
              {...register('delivery_phone')}
              aria-invalid={Boolean(errors.delivery_phone)}
              className="mt-1.5 w-full rounded-btn border border-olive/20 bg-white px-3.5 py-3 text-sm"
            />
            {errors.delivery_phone && (
              <p className="mt-1 text-xs text-terracotta">{t('storefront.phoneRequired')}</p>
            )}
          </div>

          {hasFeature('s13c') && !selectedAddress && (
            <div className="space-y-3 rounded-btn border border-olive/10 bg-cream/45 p-3.5">
              <div>
                <label
                  htmlFor="address_label"
                  className="block text-sm font-medium text-charcoal"
                >
                  {t('storefront.saveAddressLabel')}
                </label>
                <input
                  id="address_label"
                  type="text"
                  value={addressLabel}
                  onChange={(event) => setAddressLabel(event.target.value)}
                  className="mt-1.5 w-full rounded-btn border border-olive/20 bg-white px-3.5 py-2.5 text-sm"
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                loading={saveAddressMutation.isPending}
                onClick={handleSaveAddress}
                className="w-full"
              >
                {t('storefront.saveAddress')}
              </Button>
            </div>
          )}

          <div>
            <label htmlFor="customer_note" className="block text-sm font-medium text-charcoal">
              {t('storefront.deliveryNote')}
            </label>
            <textarea
              id="customer_note"
              rows={2}
              {...register('customer_note')}
              className="mt-1.5 w-full rounded-btn border border-olive/20 bg-white px-3.5 py-3 text-sm"
            />
          </div>

          <div className="rounded-btn border border-olive/10 bg-cream/60 p-3 text-sm">
            <p className="font-semibold text-charcoal">{t('storefront.paymentMethod')}</p>
            <p className="mt-1 text-charcoal/75">{t('storefront.cashOnDelivery')}</p>
          </div>
        </section>

        <aside className="surface-card h-fit space-y-4 p-5 lg:sticky lg:top-24">
          <h2 className="font-sora text-lg font-bold text-charcoal">
            {t('storefront.orderSummary')}
          </h2>
          <div className="max-h-64 space-y-3 overflow-y-auto">
            {cart.items.map((item) => (
              <div key={item.product.id} className="flex justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="line-clamp-2 font-medium text-charcoal">
                    {lang === 'ar' ? item.product.name_ar : item.product.name_fr}
                  </p>
                  <p className="text-xs text-charcoal/65">
                    <Ltr>
                      {item.quantity} × {formatDzd(item.effective_price_dzd, lang)}
                    </Ltr>
                  </p>
                </div>
                <Ltr>{formatDzd(item.line_total, lang)}</Ltr>
              </div>
            ))}
          </div>
          <div className="space-y-2 border-t border-olive/10 pt-3 text-sm">
            <SummaryLine label={t('storefront.subtotal')} value={cart.subtotal_dzd} lang={lang} />
            <SummaryLine
              label={t('storefront.discount')}
              value={`-${cart.discount_total_dzd}`}
              lang={lang}
            />
            <SummaryLine
              label={t('storefront.deliveryFee')}
              value={cart.delivery_fee_dzd}
              lang={lang}
            />
            <SummaryLine label={t('storefront.total')} value={cart.total_dzd} lang={lang} strong />
          </div>
          <Button
            type="submit"
            className="w-full"
            size="lg"
            loading={orderMutation.isPending}
            disabled={blocked || mismatch || addressesQuery.isLoading}
          >
            {t('storefront.confirmOrder')}
          </Button>
          <p className="text-xs leading-relaxed text-charcoal/60">
            {t('storefront.codNoReservation')}
          </p>
        </aside>
      </form>
    </div>
  );
}

function SummaryLine({
  label,
  value,
  lang,
  strong = false,
}: {
  label: string;
  value: string;
  lang: SupportedLang;
  strong?: boolean;
}) {
  const formatted = value.startsWith('-')
    ? `-${formatDzd(value.slice(1), lang)}`
    : formatDzd(value, lang);
  return (
    <div
      className={`flex justify-between gap-2 ${strong ? 'border-t border-olive/10 pt-2 font-sora text-base font-bold text-charcoal' : 'text-charcoal/75'}`}
    >
      <span>{label}</span>
      <Ltr>{formatted}</Ltr>
    </div>
  );
}

function emptyCart(): Cart {
  return {
    id: '',
    wilaya_code: null,
    items: [],
    subtotal_dzd: '0.00',
    discount_total_dzd: '0.00',
    delivery_fee_dzd: '0.00',
    total_dzd: '0.00',
  };
}
