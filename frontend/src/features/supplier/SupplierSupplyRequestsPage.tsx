import { useMemo, useState } from 'react';
import Decimal from 'decimal.js';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Download,
  Plus,
  Printer,
  Truck,
} from 'lucide-react';
import { getSupplierProducts } from '@/api/supplier';
import {
  createSupplierSupplyRequest,
  dispatchSupplierSupplyRequest,
  getSupplierSupplyRequests,
} from '@/api/logistics';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { useAuthStore } from '@/features/auth/authStore';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StatusPill } from '@/components/ui/StatusPill';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import { formatAlgiersDate, type SupportedLang } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { SupplyRequest, SupplyStatus } from '@/api/types';

const STEPPER_STEPS: SupplyStatus[] = ['REQUESTED', 'APPROVED', 'IN_TRANSIT', 'RECEIVED'];
const ACTIVE_STATUSES: SupplyStatus[] = [
  'REQUESTED',
  'APPROVED',
  'IN_TRANSIT',
  'REJECTED',
  'CANCELLED',
];
const PAGE_SIZE = 20;

function getVariance(reqQty: string, recQty: string | null): string {
  if (recQty === null) return '—';
  try {
    const diff = new Decimal(recQty).minus(new Decimal(reqQty));
    return `${diff.gt(0) ? '+' : ''}${diff.toString()}`;
  } catch {
    return '—';
  }
}

function downloadCsv(rows: SupplyRequest[]) {
  const header = [
    'request_number',
    'product',
    'rdc',
    'status',
    'qty_requested',
    'qty_received',
    'variance',
    'quality_approved',
    'received_at',
  ];
  const lines = rows.map((sr) =>
    [
      sr.request_number,
      sr.product.name_fr,
      sr.dest_warehouse.code,
      sr.status,
      sr.qty_requested,
      sr.qty_received ?? '',
      getVariance(sr.qty_requested, sr.qty_received),
      sr.quality_approved === null ? '' : sr.quality_approved ? 'YES' : 'NO',
      sr.received_at ?? '',
    ]
      .map((val) => `"${String(val).replace(/"/g, '""')}"`)
      .join(','),
  );
  const csv = [header.join(','), ...lines].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'zadna-supply-history.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function SupplierSupplyRequestsPage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const user = useAuthStore((s) => s.user);
  const isVerified = Boolean(user?.supplier_profile?.is_verified);
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [productId, setProductId] = useState('');
  const [rdcId, setRdcId] = useState('');
  const [qtyRequested, setQtyRequested] = useState('50');
  const [harvestedAt, setHarvestedAt] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [dispatchTarget, setDispatchTarget] = useState<SupplyRequest | null>(null);
  const [dispatchDate, setDispatchDate] = useState('');
  const [dispatchVehicle, setDispatchVehicle] = useState('');
  const [dispatchError, setDispatchError] = useState<string | null>(null);

  const discoveryQuery = useQuery({
    queryKey: queryKeys.supplierSupplyRequests({ page: 1, page_size: 100 }),
    queryFn: () => getSupplierSupplyRequests({ page: 1, page_size: 100 }),
    enabled: isVerified,
  });

  const activeQueries = useQueries({
    queries: ACTIVE_STATUSES.map((status) => ({
      queryKey: queryKeys.supplierSupplyRequests({ status, page: 1, page_size: 100 }),
      queryFn: () => getSupplierSupplyRequests({ status, page: 1, page_size: 100 }),
      enabled: isVerified && tab === 'active',
    })),
  });

  const historyQuery = useQuery({
    queryKey: queryKeys.supplierSupplyRequests({ status: 'RECEIVED', page, page_size: PAGE_SIZE }),
    queryFn: () => getSupplierSupplyRequests({ status: 'RECEIVED', page, page_size: PAGE_SIZE }),
    enabled: isVerified && tab === 'history',
  });

  const productsQuery = useQuery({
    queryKey: queryKeys.supplierProducts({ is_active: true, page: 1, page_size: 100 }),
    queryFn: () => getSupplierProducts({ is_active: true, page: 1, page_size: 100 }),
    enabled: isVerified,
  });

  const activeSupplies = useMemo(
    () =>
      activeQueries
        .flatMap((query) => query.data?.items ?? [])
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [activeQueries],
  );
  const receivedSupplies = useMemo(
    () => historyQuery.data?.items ?? [],
    [historyQuery.data?.items],
  );
  const activeTotal = activeQueries.reduce((total, query) => total + (query.data?.total ?? 0), 0);
  const activeLoading = activeQueries.some((query) => query.isLoading);
  const activeError = activeQueries.find((query) => query.isError)?.error;
  const listTotal = tab === 'active' ? activeTotal : (historyQuery.data?.total ?? 0);
  const pageCount = Math.ceil(listTotal / PAGE_SIZE);
  const visibleActiveSupplies = activeSupplies.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Discover RDC IDs from existing supply requests per contract limits (§9)
  const knownRdcs = useMemo(() => {
    const map = new Map<string, { id: string; code: string; name_fr: string }>();
    for (const sr of discoveryQuery.data?.items ?? []) {
      if (!map.has(sr.dest_warehouse.id)) {
        map.set(sr.dest_warehouse.id, sr.dest_warehouse);
      }
    }
    return Array.from(map.values());
  }, [discoveryQuery.data?.items]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['supplier', 'supply-requests'] }),
      queryClient.invalidateQueries({ queryKey: ['rdc', 'supplies'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      createSupplierSupplyRequest({
        product_id: productId,
        dest_warehouse_id: rdcId,
        qty_requested: qtyRequested.trim(),
        harvested_at: harvestedAt.trim() ? new Date(harvestedAt).toISOString() : null,
        delivery_info:
          deliveryDate.trim() && vehicle.trim()
            ? { date: deliveryDate.trim(), vehicle: vehicle.trim() }
            : null,
      }),
    onSuccess: async () => {
      await invalidate();
      pushToast({ tone: 'success', title: t('supplier.supplyCreated') });
      setCreateOpen(false);
      setFormError(null);
      setPage(1);
    },
    onError: (err) => {
      setFormError(translateApiError(err));
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const dispatchMutation = useMutation({
    mutationFn: (id: string) =>
      dispatchSupplierSupplyRequest(id, {
        delivery_info: { date: dispatchDate.trim(), vehicle: dispatchVehicle.trim() },
      }),
    onSuccess: async () => {
      await invalidate();
      pushToast({ tone: 'success', title: t('supplier.supplyDispatched') });
      setDispatchTarget(null);
      setDispatchError(null);
    },
    onError: (err) => {
      setDispatchError(translateApiError(err));
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const openCreateModal = () => {
    const firstProduct = productsQuery.data?.items[0];
    setProductId(firstProduct?.id ?? '');
    setRdcId(knownRdcs[0]?.id ?? '');
    setQtyRequested('50');
    setHarvestedAt('');
    setDeliveryDate('');
    setVehicle('');
    setFormError(null);
    setCreateOpen(true);
  };

  const handleSubmitCreate = () => {
    if (!productId || !rdcId) return;
    const product = productsQuery.data?.items.find((item) => item.id === productId);
    let quantity: Decimal;
    try {
      quantity = new Decimal(qtyRequested.trim());
    } catch {
      setFormError(t('supplier.supplyQtyInvalid'));
      return;
    }
    if (
      !product ||
      !quantity.isFinite() ||
      !quantity.gt(0) ||
      quantity.lt(new Decimal(product.min_order_qty)) ||
      (product.unit_type === 'UNIT' && !quantity.isInteger()) ||
      (product.unit_type === 'WEIGHT_KG' && quantity.decimalPlaces() > 3) ||
      !new Decimal(product.qty_step).gt(0) ||
      !quantity.mod(new Decimal(product.qty_step)).isZero()
    ) {
      setFormError(t('supplier.supplyQtyInvalid'));
      return;
    }
    if (Boolean(deliveryDate.trim()) !== Boolean(vehicle.trim())) {
      setFormError(t('supplier.supplyDateVehicleRequired'));
      return;
    }
    setFormError(null);
    createMutation.mutate();
  };

  const handleSubmitDispatch = () => {
    if (!dispatchTarget) return;
    if (!dispatchDate.trim() || !dispatchVehicle.trim()) {
      setDispatchError(t('supplier.supplyDateVehicleRequired'));
      return;
    }
    setDispatchError(null);
    dispatchMutation.mutate(dispatchTarget.id);
  };

  const exportReceivedHistory = async () => {
    try {
      const allRows: SupplyRequest[] = [];
      let pageNumber = 1;
      let total = Number.POSITIVE_INFINITY;
      while (allRows.length < total) {
        const result = await getSupplierSupplyRequests({
          status: 'RECEIVED',
          page: pageNumber,
          page_size: 100,
        });
        allRows.push(...result.items);
        total = result.total;
        pageNumber += 1;
      }
      downloadCsv(allRows);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">{t('supplier.suppliesTitle')}</h1>
          <p className="mt-1 text-sm text-charcoal/70">{t('supplier.suppliesSubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'history' && (historyQuery.data?.total ?? 0) > 0 && (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={<Printer className="h-4 w-4" strokeWidth={1.75} />}
                onClick={() => window.print()}
              >
                {t('supplier.printReceipt')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<Download className="h-4 w-4" strokeWidth={1.75} />}
                onClick={() => void exportReceivedHistory()}
              >
                {t('supplier.exportCsv')}
              </Button>
            </>
          )}
          {isVerified && knownRdcs.length > 0 && (
            <Button
              variant="primary"
              icon={<Plus className="h-4 w-4" strokeWidth={2} />}
              onClick={openCreateModal}
            >
              {t('supplier.createSupply')}
            </Button>
          )}
        </div>
      </div>

      {!isVerified && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-card-compact border border-amber/40 bg-amber/15 p-4 text-sm text-charcoal"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber" strokeWidth={1.75} />
          <p>{t('supplier.suppliesVerifiedOnly')}</p>
        </div>
      )}

      {isVerified && knownRdcs.length === 0 && !discoveryQuery.isLoading && (
        <div className="rounded-card-compact border border-olive/15 bg-cream/60 p-4 text-xs text-charcoal/80">
          {t('supplier.noRdcKnown')}
        </div>
      )}

      <div className="flex items-center gap-1 rounded-btn border border-olive/10 bg-white p-1 shadow-rest w-fit print:hidden">
        {(['active', 'history'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setTab(k);
              setPage(1);
            }}
            className={cn(
              'rounded-btn px-3.5 py-1.5 text-xs font-semibold transition',
              tab === k
                ? 'bg-olive text-cream shadow-rest'
                : 'text-charcoal/75 hover:text-charcoal',
            )}
          >
            {k === 'active'
              ? `${t('supplier.suppliesTabActive')} (${activeTotal})`
              : `${t('supplier.suppliesTabHistory')} (${historyQuery.data?.total ?? 0})`}
          </button>
        ))}
      </div>

      {discoveryQuery.isError && (
        <ErrorBanner
          message={translateApiError(discoveryQuery.error)}
          onRetry={() => void discoveryQuery.refetch()}
        />
      )}

      {(tab === 'active' ? activeError : historyQuery.isError) && (
        <ErrorBanner
          message={translateApiError(tab === 'active' ? activeError : historyQuery.error)}
          onRetry={() => {
            if (tab === 'active') {
              void Promise.all(activeQueries.map((query) => query.refetch()));
            } else {
              void historyQuery.refetch();
            }
          }}
        />
      )}

      {(tab === 'active' ? activeLoading : historyQuery.isLoading) ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, idx) => (
            <div key={idx} className="surface-card h-28 zadna-skeleton" />
          ))}
        </div>
      ) : tab === 'active' ? (
        activeTotal === 0 ? (
          <EmptyState
            icon={<Truck className="h-6 w-6" strokeWidth={1.75} />}
            title={t('supplier.emptySuppliesTitle')}
            description={t('supplier.emptySuppliesBody')}
          />
        ) : (
          <div className="space-y-4">
            {visibleActiveSupplies.map((sr) => {
              const stepIdx = STEPPER_STEPS.indexOf(sr.status);
              const isTerminalError = sr.status === 'REJECTED' || sr.status === 'CANCELLED';
              return (
                <article key={sr.id} className="surface-card space-y-4 p-5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-sora text-sm font-bold text-charcoal">
                          <Ltr>{sr.request_number}</Ltr>
                        </span>
                        <StatusPill status={sr.status} />
                      </div>
                      <p className="mt-1 text-sm font-semibold text-charcoal">
                        {sr.product.name_fr} — <Ltr>{sr.qty_requested}</Ltr>
                      </p>
                      <p className="mt-0.5 text-xs text-charcoal/70">
                        {sr.dest_warehouse.code} · {sr.dest_warehouse.name_fr} ·{' '}
                        <Ltr>{formatAlgiersDate(sr.created_at, lang)}</Ltr>
                      </p>
                      {sr.delivery_info && (
                        <p className="mt-0.5 text-xs text-charcoal/65">
                          <Ltr>
                            {sr.delivery_info.date} · {sr.delivery_info.vehicle}
                          </Ltr>
                        </p>
                      )}

                      {sr.qa_note && <p className="mt-1 text-xs text-terracotta">{sr.qa_note}</p>}
                    </div>

                    {sr.status === 'APPROVED' && (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Truck className="h-4 w-4" strokeWidth={1.75} />}
                        onClick={() => {
                          setDispatchTarget(sr);
                          setDispatchDate(sr.delivery_info?.date ?? '');
                          setDispatchVehicle(sr.delivery_info?.vehicle ?? '');
                          setDispatchError(null);
                        }}
                      >
                        {t('supplier.dispatchSupply')}
                      </Button>
                    )}
                  </div>

                  {!isTerminalError && (
                    <ol className="grid grid-cols-4 gap-2 pt-2">
                      {STEPPER_STEPS.map((step, idx) => {
                        const done = idx <= stepIdx;
                        return (
                          <li key={step} className="space-y-1">
                            <div
                              className={cn(
                                'h-1.5 rounded-full transition-colors',
                                done ? 'bg-olive' : 'bg-olive/15',
                              )}
                            />
                            <p
                              className={cn(
                                'truncate text-[11px] font-medium',
                                done ? 'text-olive' : 'text-charcoal/50',
                              )}
                            >
                              {t(`common.status.${step}`)}
                            </p>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : (historyQuery.data?.total ?? 0) === 0 ? (
        <EmptyState
          icon={<Truck className="h-6 w-6" strokeWidth={1.75} />}
          title={t('supplier.emptyHistoryTitle')}
          description={t('supplier.emptyHistoryBody')}
        />
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="bg-olive text-cream">
                  <th className="px-4 py-2.5 text-start text-xs font-semibold">
                    {t('supplier.colRequestNumber')}
                  </th>
                  <th className="px-4 py-2.5 text-start text-xs font-semibold">
                    {t('supplier.colProduct')}
                  </th>
                  <th className="px-4 py-2.5 text-start text-xs font-semibold">
                    {t('supplier.colRdc')}
                  </th>
                  <th className="px-4 py-2.5 text-start text-xs font-semibold">
                    {t('supplier.colRequestedQty')}
                  </th>
                  <th className="px-4 py-2.5 text-start text-xs font-semibold">
                    {t('supplier.colReceivedQty')}
                  </th>
                  <th className="px-4 py-2.5 text-start text-xs font-semibold">
                    {t('supplier.colVariance')}
                  </th>
                  <th className="px-4 py-2.5 text-start text-xs font-semibold">
                    {t('supplier.colQaStatus')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-olive/10 bg-white">
                {receivedSupplies.map((sr) => (
                  <tr key={sr.id}>
                    <td className="px-4 py-3 font-sora font-bold">
                      <Ltr>{sr.request_number}</Ltr>
                    </td>
                    <td className="px-4 py-3">{sr.product.name_fr}</td>
                    <td className="px-4 py-3 text-xs">{sr.dest_warehouse.code}</td>
                    <td className="px-4 py-3">
                      <Ltr>{sr.qty_requested}</Ltr>
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      <Ltr>{sr.qty_received ?? '—'}</Ltr>
                    </td>
                    <td className="px-4 py-3">
                      <Ltr>{getVariance(sr.qty_requested, sr.qty_received)}</Ltr>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {sr.quality_approved === true
                        ? t('supplier.qaApproved')
                        : sr.quality_approved === false
                          ? t('supplier.qaRejected')
                          : t('supplier.qaPending')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {pageCount > 1 && (
        <div className="flex items-center justify-between rounded-card-compact border border-olive/10 bg-white px-4 py-2.5 text-xs text-charcoal/80 print:hidden">
          <span>
            <Ltr>
              {page} / {pageCount} ({listTotal})
            </Ltr>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
              aria-label="Previous page"
              className="flex h-8 w-8 items-center justify-center rounded-btn border border-olive/15 text-olive hover:border-olive/40 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              disabled={page >= pageCount}
              onClick={() => setPage((current) => current + 1)}
              aria-label="Next page"
              className="flex h-8 w-8 items-center justify-center rounded-btn border border-olive/15 text-olive hover:border-olive/40 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}

      {/* Create Supply Request Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('supplier.createSupplyTitle')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {t('supplier.formCancel')}
            </Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              onClick={handleSubmitCreate}
            >
              {t('supplier.createSupply')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div>
            <label className="block text-xs font-semibold">{t('supplier.supplyProduct')}</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
            >
              {(productsQuery.data?.items ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {lang === 'ar' ? p.name_ar : p.name_fr} ({p.sku})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('supplier.supplyRdc')}</label>
            <select
              value={rdcId}
              onChange={(e) => setRdcId(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
            >
              {knownRdcs.map((rdc) => (
                <option key={rdc.id} value={rdc.id}>
                  {rdc.code} — {rdc.name_fr}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">{t('supplier.supplyQty')}</label>
              <input
                type="text"
                dir="ltr"
                value={qtyRequested}
                onChange={(e) => setQtyRequested(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">
                {t('supplier.supplyHarvestDate')}
              </label>
              <input
                type="date"
                dir="ltr"
                value={harvestedAt}
                onChange={(e) => setHarvestedAt(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">
                {t('supplier.supplyDeliveryDate')}
              </label>
              <input
                type="date"
                dir="ltr"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">{t('supplier.supplyVehicle')}</label>
              <input
                type="text"
                dir="ltr"
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value)}
                placeholder="Renault Master 12345 118 16"
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>
      </Modal>

      {/* Dispatch Modal */}
      <Modal
        open={Boolean(dispatchTarget)}
        onClose={() => setDispatchTarget(null)}
        title={t('supplier.dispatchSupplyTitle')}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDispatchTarget(null)}>
              {t('supplier.formCancel')}
            </Button>
            <Button
              variant="primary"
              loading={dispatchMutation.isPending}
              onClick={handleSubmitDispatch}
            >
              {t('supplier.confirmDispatch')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {dispatchError && <ErrorBanner message={dispatchError} />}
          <div>
            <label className="block text-xs font-semibold">
              {t('supplier.supplyDeliveryDate')}
            </label>
            <input
              type="date"
              dir="ltr"
              value={dispatchDate}
              onChange={(e) => setDispatchDate(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('supplier.supplyVehicle')}</label>
            <input
              type="text"
              dir="ltr"
              value={dispatchVehicle}
              onChange={(e) => setDispatchVehicle(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
