import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ColumnDef } from '@tanstack/react-table';
import { Package, SlidersHorizontal } from 'lucide-react';
import { adjustWarehouseInventory, getWarehouseInventory } from '@/api/inventory';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StatusPill } from '@/components/ui/StatusPill';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import type { InventoryRow, InventoryStatus } from '@/api/types';

export function WarehouseInventoryPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [adjustRow, setAdjustRow] = useState<InventoryRow | null>(null);
  const [deltaQty, setDeltaQty] = useState('');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [status, setStatus] = useState<InventoryStatus | ''>('');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const invQuery = useQuery({
    queryKey: queryKeys.warehouseInventory({
      status: status || undefined,
      page,
      page_size: pageSize,
    }),
    queryFn: () =>
      getWarehouseInventory({ status: status || undefined, page, page_size: pageSize }),
  });

  const adjustMutation = useMutation({
    mutationFn: () =>
      adjustWarehouseInventory({
        warehouse_id: adjustRow!.warehouse.id,
        product_id: adjustRow!.product.id,
        delta_qty: deltaQty.trim(),
        reason: reason.trim(),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['warehouse', 'inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['alerts'] }),
      ]);
      pushToast({ tone: 'success', title: t('inventory.adjustedSuccess') });
      setAdjustRow(null);
      setDeltaQty('');
      setReason('');
      setReasonError(null);
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const columns = useMemo<ColumnDef<InventoryRow, unknown>[]>(
    () => [
      {
        id: 'product',
        header: t('inventory.colProduct'),
        accessorFn: (row) => row.product.name_fr,
        cell: ({ row }) => (
          <div>
            <p className="text-sm font-semibold text-charcoal">{row.original.product.name_fr}</p>
            <p className="text-xs text-charcoal/65">
              <Ltr>{row.original.product.sku}</Ltr>
            </p>
          </div>
        ),
      },
      {
        id: 'available',
        header: t('inventory.colAvailable'),
        accessorKey: 'available_qty',
        cell: ({ getValue }) => (
          <span className="font-sora text-sm font-bold text-charcoal tabular-figures">
            <Ltr>{String(getValue())}</Ltr>
          </span>
        ),
      },
      {
        id: 'reserved',
        header: t('inventory.colReserved'),
        accessorKey: 'reserved_qty',
        cell: ({ getValue }) => <Ltr>{String(getValue())}</Ltr>,
      },
      {
        id: 'incoming',
        header: t('inventory.colIncoming'),
        accessorKey: 'incoming_qty',
        cell: ({ getValue }) => <Ltr>{String(getValue())}</Ltr>,
      },
      {
        id: 'threshold',
        header: t('inventory.colThreshold'),
        accessorKey: 'min_threshold',
        cell: ({ getValue }) => <Ltr>{String(getValue())}</Ltr>,
      },
      {
        id: 'status',
        header: t('inventory.colStatus'),
        accessorKey: 'status',
        cell: ({ row }) => <StatusPill status={row.original.status} />,
      },
      {
        id: 'actions',
        header: t('inventory.colActions'),
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            variant="secondary"
            size="sm"
            icon={<SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />}
            onClick={() => {
              setAdjustRow(row.original);
              setDeltaQty('');
              setReason('');
              setReasonError(null);
            }}
          >
            {t('inventory.adjust')}
          </Button>
        ),
      },
    ],
    [t],
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">{t('inventory.title')}</h1>
        <p className="mt-1 text-sm text-charcoal/70">{t('inventory.subtitle')}</p>
      </div>

      {invQuery.isError && (
        <ErrorBanner
          message={translateApiError(invQuery.error)}
          onRetry={() => void invQuery.refetch()}
        />
      )}

      <div className="surface-card p-4">
        <label className="flex flex-col gap-1 text-xs font-semibold sm:max-w-xs">
          {t('inventory.filterStatus')}
          <select
            aria-label={t('inventory.filterStatus')}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as InventoryStatus | '');
              setPage(1);
            }}
            className="rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm font-normal"
          >
            <option value="">{t('inventory.allStatuses')}</option>
            <option value="AVAILABLE">{t('inventory.statusAvailable')}</option>
            <option value="LOW_STOCK">{t('inventory.statusLowStock')}</option>
            <option value="OUT_OF_STOCK">{t('inventory.statusOutOfStock')}</option>
          </select>
        </label>
      </div>

      <DataTable
        data={invQuery.data?.items ?? []}
        columns={columns}
        loading={invQuery.isLoading}
        page={page}
        pageSize={pageSize}
        total={invQuery.data?.total ?? 0}
        onPageChange={setPage}
        emptyState={
          <EmptyState
            icon={<Package className="h-6 w-6" strokeWidth={1.75} />}
            title={t('inventory.emptyInventory')}
          />
        }
      />

      <Modal
        open={Boolean(adjustRow)}
        onClose={() => setAdjustRow(null)}
        title={t('inventory.adjustTitle')}
        subtitle={adjustRow ? `${adjustRow.product.name_fr} (${adjustRow.product.sku})` : undefined}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAdjustRow(null)}>
              {t('inventory.cancel')}
            </Button>
            <Button
              variant="primary"
              loading={adjustMutation.isPending}
              onClick={() => {
                if (!reason.trim()) {
                  setReasonError(t('inventory.reasonRequired'));
                  return;
                }
                adjustMutation.mutate();
              }}
            >
              {t('inventory.save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold">{t('inventory.deltaQty')}</label>
            <input
              type="text"
              dir="ltr"
              value={deltaQty}
              onChange={(e) => setDeltaQty(e.target.value)}
              placeholder="+10"
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('inventory.reason')}</label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (reasonError) setReasonError(null);
              }}
              placeholder={t('inventory.reasonPlaceholder')}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
            {reasonError && <p className="mt-1 text-xs text-terracotta">{reasonError}</p>}
          </div>
        </div>
      </Modal>
    </div>
  );
}
