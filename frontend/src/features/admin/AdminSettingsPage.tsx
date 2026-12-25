import { useEffect, useState } from 'react';
import Decimal from 'decimal.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Save, Settings } from 'lucide-react';
import { getAdminProducts, getAdminWarehouses } from '@/api/admin';
import {
  forceCancelOrder,
  getAdminSettings,
  overrideTransfer,
  updateAdminSettings,
} from '@/api/governance';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { Button } from '@/components/ui/Button';
import { ConfirmTypedDialog } from '@/components/ui/Modal';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { useToastStore } from '@/components/ui/toastStore';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function AdminSettingsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  // Settings form
  const [hours, setHours] = useState('48');
  const [discountPct, setDiscountPct] = useState('40');
  const [deliveryFee, setDeliveryFee] = useState('300');

  // Force cancel form
  const [orderUuid, setOrderUuid] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [forceCancelConfirmOpen, setForceCancelConfirmOpen] = useState(false);

  // Override transfer form
  const [srcWh, setSrcWh] = useState('');
  const [dstWh, setDstWh] = useState('');
  const [prodId, setProdId] = useState('');
  const [qty, setQty] = useState('10');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideConfirmOpen, setOverrideConfirmOpen] = useState(false);

  const settingsQuery = useQuery({
    queryKey: queryKeys.adminSettings,
    queryFn: getAdminSettings,
  });

  const warehousesQuery = useQuery({
    queryKey: queryKeys.adminWarehouses(),
    queryFn: getAdminWarehouses,
  });

  const productsQuery = useQuery({
    queryKey: queryKeys.adminProducts({ page: 1, page_size: 50 }),
    queryFn: () => getAdminProducts({ page: 1, page_size: 50 }),
  });

  useEffect(() => {
    if (!settingsQuery.data) return;
    setHours(String(settingsQuery.data.antigaspi_hours));
    setDiscountPct(String(settingsQuery.data.antigaspi_discount_pct));
    setDeliveryFee(String(settingsQuery.data.delivery_fee_dzd));
  }, [settingsQuery.data]);

  useEffect(() => {
    const whs = warehousesQuery.data ?? [];
    const nextSource =
      whs.find((warehouse) => warehouse.id === srcWh)?.type === 'REGIONAL_DC'
        ? srcWh
        : (whs.find((warehouse) => warehouse.type === 'REGIONAL_DC')?.id ?? '');
    const nextDestination =
      whs.find((warehouse) => warehouse.id === dstWh && warehouse.id !== nextSource)?.id ??
      whs.find((warehouse) => warehouse.id !== nextSource)?.id ??
      '';
    if (srcWh !== nextSource) setSrcWh(nextSource);
    if (dstWh !== nextDestination) setDstWh(nextDestination);
  }, [warehousesQuery.data, srcWh, dstWh]);

  useEffect(() => {
    const prods = productsQuery.data?.items ?? [];
    if (!prodId && prods[0]) setProdId(prods[0].id);
  }, [productsQuery.data, prodId]);

  const hoursValid = Number.isInteger(Number(hours)) && Number(hours) >= 1;
  const discountPctValid =
    Number.isInteger(Number(discountPct)) && Number(discountPct) >= 1 && Number(discountPct) <= 90;
  const deliveryFeeValid = Number.isInteger(Number(deliveryFee)) && Number(deliveryFee) >= 0;
  let quantityValid = false;
  try {
    const parsedQuantity = new Decimal(qty);
    quantityValid = parsedQuantity.isFinite() && parsedQuantity.gt(0);
  } catch {
    quantityValid = false;
  }

  const saveSettingsMutation = useMutation({
    mutationFn: () =>
      updateAdminSettings({
        antigaspi_hours: Number(hours),
        antigaspi_discount_pct: Number(discountPct),
        delivery_fee_dzd: Number(deliveryFee),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminSettings });
      pushToast({ tone: 'success', title: t('governance.settingsSaved') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const forceCancelMutation = useMutation({
    mutationFn: () => forceCancelOrder(orderUuid.trim(), cancelReason.trim()),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminAnalytics() });
      pushToast({ tone: 'success', title: t('governance.forceCancelDone') });
      setOrderUuid('');
      setCancelReason('');
      setCancelError(null);
      setForceCancelConfirmOpen(false);
    },
    onError: (err) => {
      setCancelError(translateApiError(err));
      setForceCancelConfirmOpen(false);
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const overrideMutation = useMutation({
    mutationFn: () => {
      const destination = (warehousesQuery.data ?? []).find((warehouse) => warehouse.id === dstWh);
      return overrideTransfer({
        transfer_type: destination?.type === 'REGIONAL_DC' ? 'RDC_TO_RDC' : 'RDC_TO_LOCAL',
        source_warehouse_id: srcWh,
        dest_warehouse_id: dstWh,
        items: [{ product_id: prodId, qty_requested: qty.trim() }],
        reason: overrideReason.trim(),
      });
    },
    onSuccess: async (tr) => {
      await queryClient.invalidateQueries({ queryKey: ['transfers'] });
      pushToast({
        tone: 'success',
        title: t('governance.overrideDone', { number: tr.transfer_number }),
      });
      setOverrideConfirmOpen(false);
      setOverrideReason('');
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const handleForceCancel = () => {
    if (!UUID_REGEX.test(orderUuid.trim())) {
      setCancelError(t('governance.invalidUuid'));
      return;
    }
    if (!cancelReason.trim()) {
      setCancelError(t('governance.cancelReason'));
      return;
    }
    setCancelError(null);
    setForceCancelConfirmOpen(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">{t('governance.settingsTitle')}</h1>
        <p className="mt-1 text-sm text-charcoal/70">{t('governance.settingsSubtitle')}</p>
      </div>

      {settingsQuery.isError && (
        <ErrorBanner
          message={translateApiError(settingsQuery.error)}
          onRetry={() => void settingsQuery.refetch()}
        />
      )}
      {warehousesQuery.isError && (
        <ErrorBanner
          message={translateApiError(warehousesQuery.error)}
          onRetry={() => void warehousesQuery.refetch()}
        />
      )}
      {productsQuery.isError && (
        <ErrorBanner
          message={translateApiError(productsQuery.error)}
          onRetry={() => void productsQuery.refetch()}
        />
      )}

      {/* System Settings */}
      <section className="surface-card space-y-4 p-6">
        <div className="flex items-center gap-2 border-b border-olive/10 pb-3">
          <Settings className="h-5 w-5 text-olive" strokeWidth={1.75} />
          <h2 className="text-base font-bold text-charcoal">{t('governance.settingsTitle')}</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="antigaspi-hours"
              className="block text-xs font-semibold"
            >
              {t('governance.antigaspiHours')}
            </label>
            <input
              id="antigaspi-hours"
              name="antigaspi_hours"
              type="number"
              dir="ltr"
              min={1}
              step={1}
              required
              autoComplete="off"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              aria-invalid={!hoursValid}
              aria-describedby={!hoursValid ? 'antigaspi-hours-error' : undefined}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
            {!hoursValid && (
              <p id="antigaspi-hours-error" role="alert" className="mt-1 text-xs text-terracotta">
                {t('governance.hoursInvalid')}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="antigaspi-discount" className="block text-xs font-semibold">
              {t('governance.antigaspiDiscountPct')}
            </label>
            <input
              id="antigaspi-discount"
              name="antigaspi_discount_pct"
              type="number"
              dir="ltr"
              min={1}
              max={90}
              step={1}
              required
              autoComplete="off"
              value={discountPct}
              onChange={(e) => setDiscountPct(e.target.value)}
              aria-invalid={!discountPctValid}
              aria-describedby={!discountPctValid ? 'antigaspi-discount-error' : undefined}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
            {!discountPctValid && (
              <p
                id="antigaspi-discount-error"
                role="alert"
                className="mt-1 text-xs text-terracotta"
              >
                {t('governance.discountInvalid')}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="delivery-fee" className="block text-xs font-semibold">
              {t('governance.deliveryFeeDzd')}
            </label>
            <input
              id="delivery-fee"
              name="delivery_fee_dzd"
              type="number"
              dir="ltr"
              min={0}
              step={1}
              required
              autoComplete="off"
              value={deliveryFee}
              onChange={(e) => setDeliveryFee(e.target.value)}
              aria-invalid={!deliveryFeeValid}
              aria-describedby={!deliveryFeeValid ? 'delivery-fee-error' : undefined}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
            {!deliveryFeeValid && (
              <p id="delivery-fee-error" role="alert" className="mt-1 text-xs text-terracotta">
                {t('governance.quantityInvalid')}
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            variant="primary"
            icon={<Save className="h-4 w-4" strokeWidth={1.75} />}
            loading={saveSettingsMutation.isPending}
            disabled={
              settingsQuery.isLoading ||
              settingsQuery.isError ||
              saveSettingsMutation.isPending
            }
            onClick={() => {
              if (hoursValid && discountPctValid && deliveryFeeValid) {
                saveSettingsMutation.mutate();
              }
            }}
          >
            {t('governance.saveSettings')}
          </Button>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Force Cancel by UUID */}
        <section className="surface-card space-y-4 border-terracotta/25 p-6">
          <div className="flex items-center gap-2 border-b border-terracotta/15 pb-3">
            <AlertTriangle className="h-5 w-5 text-terracotta" strokeWidth={1.75} />
            <h2 className="text-base font-bold text-charcoal">
              {t('governance.forceCancelTitle')}
            </h2>
          </div>
          <p className="text-xs text-charcoal/75">{t('governance.forceCancelHint')}</p>
          {cancelError && (
            <div id="force-cancel-error">
              <ErrorBanner message={cancelError} />
            </div>
          )}
          <div>
            <label htmlFor="force-cancel-order" className="block text-xs font-semibold">
              {t('governance.orderUuid')}
            </label>
            <input
              id="force-cancel-order"
              name="order_uuid"
              type="text"
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              value={orderUuid}
              onChange={(event) => {
                setOrderUuid(event.target.value);
                if (cancelError) setCancelError(null);
              }}
              aria-invalid={Boolean(cancelError)}
              aria-describedby={cancelError ? 'force-cancel-error' : undefined}
              className="mt-1 block w-full rounded-btn border border-terracotta/30 px-3 py-2 font-mono text-xs"
            />
          </div>
          <div>
            <label htmlFor="force-cancel-reason" className="block text-xs font-semibold">
              {t('governance.cancelReason')}
            </label>
            <textarea
              id="force-cancel-reason"
              name="cancel_reason"
              rows={2}
              autoComplete="off"
              value={cancelReason}
              onChange={(event) => {
                setCancelReason(event.target.value);
                if (cancelError) setCancelError(null);
              }}
              className="mt-1 block w-full rounded-btn border border-terracotta/30 px-3 py-2 text-sm"
            />
          </div>
          <Button
            variant="destructive"
            loading={forceCancelMutation.isPending}
            onClick={handleForceCancel}
          >
            {t('governance.forceCancelBtn')}
          </Button>
        </section>

        {/* Emergency Transfer Override */}
        <section className="surface-card space-y-4 border-terracotta/25 p-6">
          <div className="flex items-center gap-2 border-b border-terracotta/15 pb-3">
            <AlertTriangle className="h-5 w-5 text-terracotta" strokeWidth={1.75} />
            <h2 className="text-base font-bold text-charcoal">{t('governance.overrideTitle')}</h2>
          </div>
          <p className="text-xs text-charcoal/75">{t('governance.overrideHint')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="override-source" className="block text-xs font-semibold">
                {t('governance.sourceWarehouse')}
              </label>
              <select
                id="override-source"
                name="source_warehouse_id"
                value={srcWh}
                onChange={(e) => setSrcWh(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-xs"
              >
                {(warehousesQuery.data ?? [])
                  .filter((warehouse) => warehouse.type === 'REGIONAL_DC')
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {w.name_fr}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="override-destination" className="block text-xs font-semibold">
                {t('governance.destWarehouse')}
              </label>
              <select
                id="override-destination"
                name="dest_warehouse_id"
                value={dstWh}
                onChange={(e) => setDstWh(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-xs"
              >
                {(warehousesQuery.data ?? [])
                  .filter((warehouse) => warehouse.id !== srcWh)
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {w.name_fr}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="override-product" className="block text-xs font-semibold">
                {t('governance.product')}
              </label>
              <select
                id="override-product"
                name="product_id"
                value={prodId}
                onChange={(e) => setProdId(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-xs"
              >
                {(productsQuery.data?.items ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name_fr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="override-quantity" className="block text-xs font-semibold">
                {t('governance.quantity')}
              </label>
              <input
                id="override-quantity"
                name="quantity"
                type="number"
                dir="ltr"
                min={0}
                step="any"
                autoComplete="off"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                aria-invalid={!quantityValid}
                aria-describedby={!quantityValid ? 'override-quantity-error' : undefined}
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
              {!quantityValid && (
                <p
                  id="override-quantity-error"
                  role="alert"
                  className="mt-1 text-xs text-terracotta"
                >
                  {t('governance.deliveryFeeInvalid')}
                </p>
              )}
            </div>
          </div>
          <div>
            <label htmlFor="override-reason" className="block text-xs font-semibold">
              {t('governance.overrideReason')}
            </label>
            <textarea
              id="override-reason"
              name="override_reason"
              rows={2}
              autoComplete="off"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-terracotta/30 px-3 py-2 text-sm"
            />
          </div>
          <Button
            variant="destructive"
            disabled={
              warehousesQuery.isLoading ||
              warehousesQuery.isError ||
              productsQuery.isLoading ||
              productsQuery.isError ||
              !srcWh ||
              !dstWh ||
              srcWh === dstWh ||
              !prodId ||
              !quantityValid ||
              !overrideReason.trim() ||
              overrideMutation.isPending
            }
            onClick={() => setOverrideConfirmOpen(true)}
          >
            {t('governance.overrideBtn')}
          </Button>
        </section>
      </div>

      <ConfirmTypedDialog
        open={forceCancelConfirmOpen}
        onClose={() => setForceCancelConfirmOpen(false)}
        onConfirm={() => forceCancelMutation.mutate()}
        title={t('governance.forceCancelConfirmTitle')}
        description={t('governance.forceCancelConfirmDesc')}
        requiredWord="CANCEL"
        confirmLabel={t('governance.forceCancelBtn')}
        cancelLabel={t('governance.cancel')}
        loading={forceCancelMutation.isPending}
      />

      <ConfirmTypedDialog
        open={overrideConfirmOpen}
        onClose={() => setOverrideConfirmOpen(false)}
        onConfirm={() => overrideMutation.mutate()}
        title={t('governance.overrideConfirmTitle')}
        description={t('governance.overrideConfirmDesc')}
        requiredWord="OVERRIDE"
        confirmLabel={t('governance.overrideBtn')}
        cancelLabel={t('governance.cancel')}
        loading={overrideMutation.isPending}
      />
    </div>
  );
}
