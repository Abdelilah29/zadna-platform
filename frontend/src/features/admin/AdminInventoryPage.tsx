import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ColumnDef } from '@tanstack/react-table';
import { Package, RefreshCw } from 'lucide-react';
import { getAdminWarehouses } from '@/api/admin';
import { getWarehouseInventory, runAdminReplenishment } from '@/api/inventory';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { StatusPill } from '@/components/ui/StatusPill';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import type { InventoryRow, InventoryStatus } from '@/api/types';

export function AdminInventoryPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const [warehouseId, setWarehouseId] = useState('');
  const [status, setStatus] = useState<InventoryStatus | ''>('');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const warehousesQuery = useQuery({
    queryKey: queryKeys.adminWarehouses(),
    queryFn: getAdminWarehouses,
  });

  const invQuery = useQuery({
    queryKey: queryKeys.warehouseInventory({
      warehouse_id: warehouseId || undefined,
      status: status || undefined,
      page,
      page_size: pageSize,
    }),
    queryFn: () =>
      getWarehouseInventory({
        warehouse_id: warehouseId || undefined,
        status: status || undefined,
        page,
        page_size: pageSize,
      }),
  });

  const replenishmentMutation = useMutation({
    mutationFn: runAdminReplenishment,
    onSuccess: async (report) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['warehouse', 'inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['transfers'] }),
        queryClient.invalidateQueries({ queryKey: ['alerts'] }),
        queryClient.invalidateQueries({ queryKey: ['rdc', 'supplies'] }),
      ]);
      pushToast({
        tone: 'success',
        title: t('inventory.replenishmentDone', {
          transfers: report.transfers_created,
          supplies: report.supply_requests_created,
          low: report.low_stock_detected,
        }),
      });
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
        id: 'warehouse',
        header: t('inventory.colWarehouse'),
        accessorFn: (row) => `${row.warehouse.code} — ${row.warehouse.name_fr}`,
      },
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
          <span className="font-sora text-sm font-bold tabular-figures">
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
    ],
    [t],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">{t('inventory.navGlobalInventory')}</h1>
          <p className="mt-1 text-sm text-charcoal/70">{t('inventory.subtitle')}</p>
        </div>

        <Button
          variant="primary"
          icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />}
          loading={replenishmentMutation.isPending}
          onClick={() => replenishmentMutation.mutate()}
        >
          {t('inventory.runReplenishment')}
        </Button>
      </div>

      <div className="surface-card flex flex-col gap-3 p-4 sm:flex-row">
        <label className="flex flex-col gap-1 text-xs font-semibold sm:max-w-sm">
          {t('inventory.colWarehouse')}
          <select
            aria-label={t('inventory.colWarehouse')}
            value={warehouseId}
            onChange={(e) => {
              setWarehouseId(e.target.value);
              setPage(1);
            }}
            className="rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm font-normal"
          >
            <option value="">{t('inventory.selectWarehouse')}</option>
            {(warehousesQuery.data ?? []).map((w) => (
              <option key={w.id} value={w.id}>
                {w.code} — {w.name_fr}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold sm:max-w-xs">
          {t('inventory.filterStatus')}
          <select
            aria-label={t('inventory.filterStatus')}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as InventoryStatus | '');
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
        {warehousesQuery.isError && (
          <ErrorBanner
            message={translateApiError(warehousesQuery.error)}
            onRetry={() => void warehousesQuery.refetch()}
          />
        )}
      </div>

      {invQuery.isError && (
        <ErrorBanner
          message={translateApiError(invQuery.error)}
          onRetry={() => void invQuery.refetch()}
        />
      )}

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
    </div>
  );
}
