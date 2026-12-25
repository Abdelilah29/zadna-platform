import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, CheckCircle2, PackageCheck, Truck, XCircle } from 'lucide-react';
import {
  approveTransfer,
  dispatchTransfer,
  getTransfers,
  receiveTransfer,
  rejectTransfer,
} from '@/api/logistics';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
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
];

export function RdcTransfersPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [statusFilter, setStatusFilter] = useState<'' | TransferStatus>('');
  const [dispatchTarget, setDispatchTarget] = useState<Transfer | null>(null);
  const [shippedMap, setShippedMap] = useState<Record<string, string>>({});
  const [eta, setEta] = useState('');

  const [receiveTarget, setReceiveTarget] = useState<Transfer | null>(null);
  const [receivedMap, setReceivedMap] = useState<Record<string, string>>({});

  const transfersQuery = useQuery({
    queryKey: queryKeys.transfers({ status: statusFilter || undefined }),
    queryFn: () => getTransfers({ status: statusFilter || undefined }),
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
    mutationFn: (id: string) => rejectTransfer(id, 'Rejected by RDC'),
    onSuccess: async () => {
      await invalidate();
      pushToast({ tone: 'info', title: t('rdc.transferUpdated') });
    },
  });

  const dispatchMutation = useMutation({
    mutationFn: (tr: Transfer) =>
      dispatchTransfer(tr.id, {
        items: tr.items.map((item) => ({
          product_id: item.product.id,
          qty_shipped: shippedMap[item.product.id] ?? item.qty_requested,
        })),
        estimated_arrival_at: eta.trim() || null,
      }),
    onSuccess: async () => {
      await invalidate();
      pushToast({ tone: 'success', title: t('rdc.transferUpdated') });
      setDispatchTarget(null);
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
  });

  const transfers = transfersQuery.data?.items ?? [];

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
            onClick={() => setStatusFilter(tab)}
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
                {tr.status === 'REQUESTED' && (
                  <>
                    <Button
                      variant="destructive"
                      size="sm"
                      icon={<XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />}
                      onClick={() => rejectMutation.mutate(tr.id)}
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
                {tr.status === 'APPROVED' && (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Truck className="h-3.5 w-3.5" strokeWidth={1.75} />}
                    onClick={() => {
                      const nextMap: Record<string, string> = {};
                      for (const item of tr.items) nextMap[item.product.id] = item.qty_requested;
                      setShippedMap(nextMap);
                      setEta('');
                      setDispatchTarget(tr);
                    }}
                  >
                    {t('rdc.dispatch')}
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
                    {t('rdc.receive')}
                  </Button>
                )}
              </div>
            </article>
          ))}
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
            <Button
              variant="primary"
              loading={dispatchMutation.isPending}
              onClick={() => dispatchTarget && dispatchMutation.mutate(dispatchTarget)}
            >
              {t('rdc.confirmDispatch')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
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
              type="text"
              dir="ltr"
              value={eta}
              onChange={(e) => setEta(e.target.value)}
              placeholder="2026-12-26T10:00:00Z"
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
            <Button
              variant="primary"
              loading={receiveMutation.isPending}
              onClick={() => receiveTarget && receiveMutation.mutate(receiveTarget)}
            >
              {t('rdc.confirmTransferReceive')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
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
    </div>
  );
}
