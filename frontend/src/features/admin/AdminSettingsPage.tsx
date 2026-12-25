import { useEffect, useState } from 'react';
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
    if (!srcWh && whs[0]) setSrcWh(whs[0].id);
    if (!dstWh && whs[1]) setDstWh(whs[1].id);
  }, [warehousesQuery.data, srcWh, dstWh]);

  useEffect(() => {
    const prods = productsQuery.data?.items ?? [];
    if (!prodId && prods[0]) setProdId(prods[0].id);
  }, [productsQuery.data, prodId]);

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
    },
    onError: (err) => {
      setCancelError(translateApiError(err));
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const overrideMutation = useMutation({
    mutationFn: () =>
      overrideTransfer({
        source_warehouse_id: srcWh,
        dest_warehouse_id: dstWh,
        product_id: prodId,
        quantity: qty.trim(),
        reason: overrideReason.trim(),
      }),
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
    forceCancelMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">{t('governance.settingsTitle')}</h1>
        <p className="mt-1 text-sm text-charcoal/70">{t('governance.settingsSubtitle')}</p>
      </div>

      {/* System Settings */}
      <section className="surface-card space-y-4 p-6">
        <div className="flex items-center gap-2 border-b border-olive/10 pb-3">
          <Settings className="h-5 w-5 text-olive" strokeWidth={1.75} />
          <h2 className="text-base font-bold text-charcoal">{t('governance.settingsTitle')}</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold">{t('governance.antigaspiHours')}</label>
            <input
              type="number"
              dir="ltr"
              min={1}
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">
              {t('governance.antigaspiDiscountPct')}
            </label>
            <input
              type="number"
              dir="ltr"
              min={1}
              max={90}
              value={discountPct}
              onChange={(e) => setDiscountPct(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('governance.deliveryFeeDzd')}</label>
            <input
              type="number"
              dir="ltr"
              min={0}
              value={deliveryFee}
              onChange={(e) => setDeliveryFee(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            variant="primary"
            icon={<Save className="h-4 w-4" strokeWidth={1.75} />}
            loading={saveSettingsMutation.isPending}
            onClick={() => saveSettingsMutation.mutate()}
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
            <h2 className="text-base font-bold text-charcoal">{t('governance.forceCancelTitle')}</h2>
          </div>
          <p className="text-xs text-charcoal/75">{t('governance.forceCancelHint')}</p>
          {cancelError && <ErrorBanner message={cancelError} />}
          <div>
            <label className="block text-xs font-semibold">{t('governance.orderUuid')}</label>
            <input
              type="text"
              dir="ltr"
              value={orderUuid}
              onChange={(e) => setOrderUuid(e.target.value)}
              placeholder="00000000-0000-4000-8000-000000000000"
              className="mt-1 block w-full rounded-btn border border-terracotta/30 px-3 py-2 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('governance.cancelReason')}</label>
            <textarea
              rows={2}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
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
              <label className="block text-xs font-semibold">{t('governance.sourceWarehouse')}</label>
              <select
                value={srcWh}
                onChange={(e) => setSrcWh(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-xs"
              >
                {(warehousesQuery.data ?? []).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.name_fr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold">{t('governance.destWarehouse')}</label>
              <select
                value={dstWh}
                onChange={(e) => setDstWh(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-xs"
              >
                {(warehousesQuery.data ?? []).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.name_fr}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">{t('governance.product')}</label>
              <select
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
              <label className="block text-xs font-semibold">{t('governance.quantity')}</label>
              <input
                type="text"
                dir="ltr"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('governance.overrideReason')}</label>
            <textarea
              rows={2}
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-terracotta/30 px-3 py-2 text-sm"
            />
          </div>
          <Button
            variant="destructive"
            disabled={!srcWh || !dstWh || !prodId || !overrideReason.trim()}
            onClick={() => setOverrideConfirmOpen(true)}
          >
            {t('governance.overrideBtn')}
          </Button>
        </section>
      </div>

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
