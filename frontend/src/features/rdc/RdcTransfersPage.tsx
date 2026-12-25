import { useState } from 'react';
import Decimal from 'decimal.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  PackageCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { getWarehouseInventory } from '@/api/inventory';
import {
  approveTransfer,
  dispatchTransfer,
  getTransfers,
  receiveTransfer,
  rejectTransfer,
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
import { cn } from '@/lib/cn';
import type { Transfer, TransferStatus } from '@/api/types';

const TRANSFER_TABS: Array<'' | TransferStatus> = [
  '',
  'REQUESTED',
  'APPROVED',
  'IN_TRANSIT',
  'RECEIVED',
  'REJECTED',
  'CANCELLED',
];
const PAGE_SIZE = 20;

export function RdcTransfersPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const assignedWarehouseId = useAuthStore((s) => s.user?.assigned_warehouse?.id ?? '');

  const [statusFilter, setStatusFilter] = useState<'' | TransferStatus>('');
  const [page, setPage] = useState(1);
  const [dispatchTarget, setDispatchTarget] = useState<Transfer | null>(null);
  const [shippedMap, setShippedMap] = useState<Record<string, string>>({});
  const [eta, setEta] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [receiveTarget, setReceiveTarget] = useState<Transfer | null>(null);
  const [receivedMap, setReceivedMap] = useState<Record<string, string>>({});
  const [rejectTarget, setRejectTarget] = useState<Transfer | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const transfersQuery = useQuery({
    queryKey: queryKeys.transfers({
      status: statusFilter || undefined,
      page,
      page_size: PAGE_SIZE,
    }),
    queryFn: () => getTransfers({ status: statusFilter || undefined, page, page_size: PAGE_SIZE }),
  });

  const inventoryQuery = useQuery({
    queryKey: queryKeys.warehouseInventory({ page: 1, page_size: 100 }),
    queryFn: () => getWarehouseInventory({ page: 1, page_size: 100 }),
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['transfers'] }),
      queryClient.invalidateQueries({ queryKey: ['warehouse', 'inventory'] }),
    ]);
  };

  const approveMutation = useMutation({
    mutationFn: approveTransfer,
    onSuccess: async () => {
      await invalidate();
      pushToast({ tone: 'success', title: t('rdc.transferUpdated') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (input: { id: string; reason: string }) => rejectTransfer(input.id, input.reason),
    onSuccess: async () => {
      await invalidate();
      pushToast({ tone: 'info', title: t('rdc.transferUpdated') });
      setRejectTarget(null);
      setRejectReason('');
      setRejectError(null);
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const dispatchMutation = useMutation({
    mutationFn: (input: { transfer: Transfer; estimatedArrival: string | null }) =>
      dispatchTransfer(input.transfer.id, {
        items: input.transfer.items.map((item) => ({
          product_id: item.product.id,
          qty_shipped: shippedMap[item.product.id] ?? item.qty_requested,
        })),
        estimated_arrival_at: input.estimatedArrival,
      }),
    onSuccess: async () => {
      await invalidate();
      pushToast({ tone: 'success', title: t('rdc.transferUpdated') });
      setDispatchTarget(null);
      setFormError(null);
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const receiveMutation = useMutation({
    mutationFn: (tr: Transfer) =>
      receiveTransfer(tr.id, {
        items: tr.items.map((item) => ({
          product_id: item.product.id,
          qty_received: receivedMap[item.product.id] ?? item.qty_shipped ?? item.qty_requested,
        })),
      }),
    onSuccess: async () => {
      await invalidate();
      pushToast({ tone: 'success', title: t('rdc.transferUpdated') });
      setReceiveTarget(null);
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const transfers = transfersQuery.data?.items ?? [];
  const pageCount = Math.ceil((transfersQuery.data?.total ?? 0) / PAGE_SIZE);
  const unitTypes = new Map(
    (inventoryQuery.data?.items ?? []).map((row) => [row.product.id, row.product.unit_type]),
  );

  const validateQuantities = (
    target: Transfer,
    values: Record<string, string>,
    kind: 'shipped' | 'received',
  ) => {
    for (const item of target.items) {
      let quantity: Decimal;
      try {
        quantity = new Decimal(values[item.product.id] ?? '');
      } catch {
        return false;
      }
      const unitType = unitTypes.get(item.product.id);
      const maximum = new Decimal(
        kind === 'shipped' ? item.qty_requested : (item.qty_shipped ?? item.qty_requested),
      );
      if (
        !unitType ||
        !quantity.isFinite() ||
        (kind === 'shipped' ? !quantity.gt(0) : quantity.lt(0)) ||
        quantity.gt(maximum) ||
        (unitType === 'UNIT' && !quantity.isInteger()) ||
        (unitType === 'WEIGHT_KG' && quantity.decimalPlaces() > 3)
      ) {
        return false;
      }
    }
    return true;
  };

  const submitDispatch = () => {
    if (!dispatchTarget) return;
    if (!validateQuantities(dispatchTarget, shippedMap, 'shipped')) {
      setFormError(t('supplier.supplyQtyInvalid'));
      return;
    }
    let arrival: string | null = null;
    if (eta.trim()) {
      const date = new Date(eta);
      if (!Number.isFinite(date.getTime())) {
        setFormError(t('rdc.invalidEta'));
        return;
      }
      arrival = date.toISOString();
    }
    setFormError(null);
    dispatchMutation.mutate({ transfer: dispatchTarget, estimatedArrival: arrival });
  };

  const submitReceive = () => {
    if (!receiveTarget) return;
    if (!validateQuantities(receiveTarget, receivedMap, 'received')) {
      setFormError(t('supplier.supplyQtyInvalid'));
      return;
    }
    setFormError(null);
    receiveMutation.mutate(receiveTarget);
  };

  const submitReject = () => {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setRejectError(t('rdc.rejectReasonRequired'));
      return;
    }
    setRejectError(null);
    rejectMutation.mutate({ id: rejectTarget.id, reason: rejectReason.trim() });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">{t('rdc.transfersTitle')}</h1>
        <p className="mt-1 text-sm text-charcoal/70">{t('rdc.transfersSubtitle')}</p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {TRANSFER_TABS.map((tab) => (
          <button
            key={tab || 'all'}
            type="button"
            onClick={() => {
              setStatusFilter(tab);
              setPage(1);
            }}
            className={cn(
              'min-h-[36px] rounded-full border px-3.5 py-1 text-xs font-semibold transition',
              statusFilter === tab
                ? 'border-olive bg-olive text-cream shadow-rest'
                : 'border-olive/15 bg-white text-charcoal/80 hover:border-olive/40',
            )}
          >
            {tab ? t(`common.status.${tab}`) : t('rdc.all')}
          </button>
        ))}
      </div>

      {transfersQuery.isError && (
        <ErrorBanner
          message={translateApiError(transfersQuery.error)}
          onRetry={() => void transfersQuery.refetch()}
        />
      )}
      {inventoryQuery.isError && (
        <ErrorBanner
          message={translateApiError(inventoryQuery.error)}
          onRetry={() => void inventoryQuery.refetch()}
        />
      )}

      {transfersQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="surface-card h-28 zadna-skeleton" />
          ))}
        </div>
      ) : transfers.length === 0 ? (
        <EmptyState
          icon={<ArrowLeftRight className="h-6 w-6" strokeWidth={1.75} />}
          title={t('rdc.emptyTransfers')}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {transfers.map((tr) => (
            <article key={tr.id} className="surface-card flex flex-col justify-between gap-4 p-5">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-sora text-sm font-bold text-charcoal">
                      <Ltr>{tr.transfer_number}</Ltr>
                    </p>
                    <p className="text-xs text-charcoal/70">
                      {tr.source_warehouse.code} → {tr.dest_warehouse.code}
                    </p>
                  </div>
                  <StatusPill status={tr.status} />
                </div>

                <ul className="space-y-1 text-xs text-charcoal/85">
                  {tr.items.map((item) => (
                    <li key={item.product.id} className="flex justify-between gap-2">
                      <span>{item.product.name_fr}</span>
                      <span className="font-semibold">
                        <Ltr>{item.qty_requested}</Ltr>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-olive/10 pt-3">
                {tr.status === 'REQUESTED' && tr.source_warehouse.id === assignedWarehouseId && (
                  <>
                    <Button
                      variant="destructive"
                      size="sm"
                      icon={<XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />}
                      onClick={() => {
                        setRejectTarget(tr);
                        setRejectReason('');
                        setRejectError(null);
                      }}
                    >
                      {t('rdc.reject')}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />}
                      onClick={() => approveMutation.mutate(tr.id)}
                    >
                      {t('rdc.approve')}
                    </Button>
                  </>
                )}
                {tr.status === 'APPROVED' && tr.source_warehouse.id === assignedWarehouseId && (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Truck className="h-3.5 w-3.5" strokeWidth={1.75} />}
                    onClick={() => {
                      const nextMap: Record<string, string> = {};
                      for (const item of tr.items) nextMap[item.product.id] = item.qty_requested;
                      setShippedMap(nextMap);
                      setEta('');
                      setFormError(null);
                      setDispatchTarget(tr);
                    }}
                  >
                    {t('rdc.dispatch')}
                  </Button>
                )}
                {tr.status === 'IN_TRANSIT' && tr.dest_warehouse.id === assignedWarehouseId && (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<PackageCheck className="h-3.5 w-3.5" strokeWidth={1.75} />}
                    onClick={() => {
                      const nextMap: Record<string, string> = {};
                      for (const item of tr.items) {
                        nextMap[item.product.id] = item.qty_shipped ?? item.qty_requested;
                      }
                      setReceivedMap(nextMap);
                      setFormError(null);
                      setReceiveTarget(tr);
                    }}
                  >
                    {t('rdc.receive')}
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {pageCount > 1 && (
        <div className="flex items-center justify-between rounded-card-compact border border-olive/10 bg-white px-4 py-2.5 text-xs text-charcoal/80">
          <span>
            <Ltr>
              {page} / {pageCount} ({transfersQuery.data?.total ?? 0})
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

      {/* Dispatch Modal */}
      <Modal
        open={Boolean(dispatchTarget)}
        onClose={() => setDispatchTarget(null)}
        title={t('rdc.dispatch')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDispatchTarget(null)}>
              {t('rdc.cancel')}
            </Button>
            <Button variant="primary" loading={dispatchMutation.isPending} onClick={submitDispatch}>
              {t('rdc.confirmDispatch')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {formError && <ErrorBanner message={formError} />}
          {dispatchTarget?.items.map((item) => (
            <div key={item.product.id}>
              <label className="block text-xs font-semibold">
                {item.product.name_fr} ({t('rdc.qtyShipped')})
              </label>
              <input
                type="text"
                dir="ltr"
                value={shippedMap[item.product.id] ?? item.qty_requested}
                onChange={(e) =>
                  setShippedMap((prev) => ({ ...prev, [item.product.id]: e.target.value }))
                }
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
            </div>
          ))}
          <div>
            <label className="block text-xs font-semibold">{t('rdc.eta')}</label>
            <input
              type="datetime-local"
              dir="ltr"
              value={eta}
              onChange={(e) => setEta(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </Modal>

      {/* Receive Modal */}
      <Modal
        open={Boolean(receiveTarget)}
        onClose={() => setReceiveTarget(null)}
        title={t('rdc.receive')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setReceiveTarget(null)}>
              {t('rdc.cancel')}
            </Button>
            <Button variant="primary" loading={receiveMutation.isPending} onClick={submitReceive}>
              {t('rdc.confirmTransferReceive')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {formError && <ErrorBanner message={formError} />}
          {receiveTarget?.items.map((item) => (
            <div key={item.product.id}>
              <label className="block text-xs font-semibold">
                {item.product.name_fr} ({t('rdc.qtyReceived')})
              </label>
              <input
                type="text"
                dir="ltr"
                value={receivedMap[item.product.id] ?? item.qty_shipped ?? item.qty_requested}
                onChange={(e) =>
                  setReceivedMap((prev) => ({ ...prev, [item.product.id]: e.target.value }))
                }
                className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
              />
            </div>
          ))}
        </div>
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        dangerHeader
        size="sm"
        title={t('rdc.rejectTransferTitle')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              {t('rdc.cancel')}
            </Button>
            <Button variant="destructive" loading={rejectMutation.isPending} onClick={submitReject}>
              {t('rdc.confirmReject')}
            </Button>
          </div>
        }
      >
        {rejectError && <ErrorBanner message={rejectError} />}
        <label className="block text-xs font-semibold">{t('rdc.rejectReason')}</label>
        <textarea
          rows={3}
          value={rejectReason}
          onChange={(event) => setRejectReason(event.target.value)}
          className="mt-1.5 block w-full rounded-btn border border-terracotta/30 px-3 py-2 text-sm"
        />
      </Modal>
    </div>
  );
}
