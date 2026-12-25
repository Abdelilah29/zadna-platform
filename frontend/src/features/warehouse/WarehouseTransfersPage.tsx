import { useMemo, useState } from 'react';
import Decimal from 'decimal.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  PackageCheck,
  Plus,
  XCircle,
} from 'lucide-react';
import { getWarehouseInventory } from '@/api/inventory';
import { cancelTransfer, createTransfer, getTransfers, receiveTransfer } from '@/api/logistics';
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
import type { Transfer } from '@/api/types';

const PAGE_SIZE = 20;

export function WarehouseTransfersPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const myWarehouseId = useAuthStore((s) => s.user?.assigned_warehouse?.id ?? '');

  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [sourceRdcId, setSourceRdcId] = useState('');
  const [productId, setProductId] = useState('');
  const [qtyRequested, setQtyRequested] = useState('20');

  const [receiveTarget, setReceiveTarget] = useState<Transfer | null>(null);
  const [receivedMap, setReceivedMap] = useState<Record<string, string>>({});
  const [receiveError, setReceiveError] = useState<string | null>(null);

  const transfersQuery = useQuery({
    queryKey: queryKeys.transfers({ page, page_size: PAGE_SIZE }),
    queryFn: () => getTransfers({ page, page_size: PAGE_SIZE }),
  });

  const discoveryQuery = useQuery({
    queryKey: queryKeys.transfers({ page: 1, page_size: 100 }),
    queryFn: () => getTransfers({ page: 1, page_size: 100 }),
  });

  const inventoryQuery = useQuery({
    queryKey: queryKeys.warehouseInventory({ page: 1, page_size: 100 }),
    queryFn: () => getWarehouseInventory({ page: 1, page_size: 100 }),
  });

  const transfers = useMemo(() => transfersQuery.data?.items ?? [], [transfersQuery.data?.items]);
  const pageCount = Math.ceil((transfersQuery.data?.total ?? 0) / PAGE_SIZE);

  // Per Master Prompt §9: derive allowed source RDCs only from transfers already seen
  const knownSourceRdcs = useMemo(() => {
    const map = new Map<string, { id: string; code: string; name_fr: string }>();
    for (const tr of discoveryQuery.data?.items ?? []) {
      if (tr.dest_warehouse.id === myWarehouseId && tr.source_warehouse.id !== myWarehouseId) {
        map.set(tr.source_warehouse.id, tr.source_warehouse);
      }
    }
    return Array.from(map.values());
  }, [discoveryQuery.data?.items, myWarehouseId]);

  const unitTypes = new Map(
    (inventoryQuery.data?.items ?? []).map((row) => [row.product.id, row.product.unit_type]),
  );

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['transfers'] }),
      queryClient.invalidateQueries({ queryKey: ['warehouse', 'inventory'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      createTransfer({
        source_warehouse_id: sourceRdcId,
        dest_warehouse_id: myWarehouseId,
        items: [{ product_id: productId, qty_requested: qtyRequested.trim() }],
      }),
    onSuccess: async () => {
      await invalidate();
      pushToast({ tone: 'success', title: t('warehouse.transferCreated') });
      setCreateOpen(false);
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
      pushToast({ tone: 'success', title: t('warehouse.transferReceived') });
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

  const cancelMutation = useMutation({
    mutationFn: cancelTransfer,
    onSuccess: async () => {
      await invalidate();
      pushToast({ tone: 'info', title: t('warehouse.transferCancelled') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const openCreateModal = () => {
    setSourceRdcId(knownSourceRdcs[0]?.id ?? '');
    setProductId(inventoryQuery.data?.items[0]?.product.id ?? '');
    setQtyRequested('20');
    setCreateOpen(true);
  };

  const submitReceive = () => {
    if (!receiveTarget) return;
    for (const item of receiveTarget.items) {
      let quantity: Decimal;
      try {
        quantity = new Decimal(receivedMap[item.product.id] ?? '');
      } catch {
        setReceiveError(t('supplier.supplyQtyInvalid'));
        return;
      }
      const maximum = new Decimal(item.qty_shipped ?? item.qty_requested);
      const unitType = unitTypes.get(item.product.id);
      if (
        !unitType ||
        !quantity.isFinite() ||
        quantity.lt(0) ||
        quantity.gt(maximum) ||
        (unitType === 'UNIT' && !quantity.isInteger()) ||
        (unitType === 'WEIGHT_KG' && quantity.decimalPlaces() > 3)
      ) {
        setReceiveError(t('supplier.supplyQtyInvalid'));
        return;
      }
    }
    setReceiveError(null);
    receiveMutation.mutate(receiveTarget);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">{t('warehouse.transfersTitle')}</h1>
          <p className="mt-1 text-sm text-charcoal/70">{t('warehouse.transfersSubtitle')}</p>
        </div>

        {knownSourceRdcs.length > 0 && myWarehouseId && (
          <Button
            variant="primary"
            icon={<Plus className="h-4 w-4" strokeWidth={2} />}
            onClick={openCreateModal}
          >
            {t('warehouse.requestReplenishment')}
          </Button>
        )}
      </div>

      {knownSourceRdcs.length === 0 && !transfersQuery.isLoading && (
        <div className="rounded-card-compact border border-olive/15 bg-cream/60 p-4 text-xs text-charcoal/80">
          <p className="font-semibold text-charcoal">{t('warehouse.noKnownRdcTitle')}</p>
          <p className="mt-0.5">{t('warehouse.noKnownRdcBody')}</p>
        </div>
      )}

      {transfersQuery.isError && (
        <ErrorBanner
          message={translateApiError(transfersQuery.error)}
          onRetry={() => void transfersQuery.refetch()}
        />
      )}

      {transfersQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="surface-card h-28 zadna-skeleton" />
          ))}
        </div>
      ) : transfers.length === 0 ? (
        <EmptyState
          icon={<ArrowLeftRight className="h-6 w-6" strokeWidth={1.75} />}
          title={t('warehouse.emptyTransfersTitle')}
          description={t('warehouse.emptyTransfersBody')}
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
                        <Ltr>{item.qty_shipped ?? item.qty_requested}</Ltr>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-olive/10 pt-3">
                {tr.status === 'REQUESTED' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />}
                    loading={cancelMutation.isPending && cancelMutation.variables === tr.id}
                    onClick={() => cancelMutation.mutate(tr.id)}
                  >
                    {t('warehouse.cancelTransfer')}
                  </Button>
                )}

                {tr.status === 'IN_TRANSIT' && (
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
                      setReceiveTarget(tr);
                    }}
                  >
                    {t('warehouse.receiveTransfer')}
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

      {/* Request Replenishment Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('warehouse.requestReplenishment')}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {t('warehouse.cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={!sourceRdcId || !productId || !qtyRequested.trim()}
              loading={createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {t('warehouse.requestReplenishment')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold">{t('warehouse.sourceRdc')}</label>
            <select
              value={sourceRdcId}
              onChange={(e) => setSourceRdcId(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
            >
              {knownSourceRdcs.map((rdc) => (
                <option key={rdc.id} value={rdc.id}>
                  {rdc.code} — {rdc.name_fr}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('warehouse.transferProduct')}</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
            >
              {(inventoryQuery.data?.items ?? []).map((row) => (
                <option key={row.product.id} value={row.product.id}>
                  {row.product.name_fr} ({row.product.sku})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('warehouse.transferQty')}</label>
            <input
              type="text"
              dir="ltr"
              value={qtyRequested}
              onChange={(e) => setQtyRequested(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </Modal>

      {/* Receive Transfer Modal */}
      <Modal
        open={Boolean(receiveTarget)}
        onClose={() => setReceiveTarget(null)}
        title={t('warehouse.receiveTransferTitle')}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setReceiveTarget(null)}>
              {t('warehouse.cancel')}
            </Button>
            <Button variant="primary" loading={receiveMutation.isPending} onClick={submitReceive}>
              {t('warehouse.confirmReceive')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {receiveError && <ErrorBanner message={receiveError} />}
          {receiveTarget?.items.map((item) => (
            <div key={item.product.id}>
              <label className="block text-xs font-semibold">
                {item.product.name_fr} ({t('warehouse.qtyShipped')}:{' '}
                <Ltr>{item.qty_shipped ?? item.qty_requested}</Ltr>)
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
    </div>
  );
}
