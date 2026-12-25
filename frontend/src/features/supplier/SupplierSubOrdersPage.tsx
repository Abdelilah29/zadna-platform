import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ColumnDef } from '@tanstack/react-table';
import { CheckCircle2, ClipboardList, Eye, Package, PackageCheck, XCircle } from 'lucide-react';
import { getSupplierSubOrders } from '@/api/supplier';
import { transitionSubOrder } from '@/api/orders';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { DataTable } from '@/components/ui/DataTable';
import { Drawer } from '@/components/ui/Drawer';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { StatusPill } from '@/components/ui/StatusPill';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import { formatAlgiersDate, formatDzd, type SupportedLang } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { SubOrderStatus, SupplierSubOrderItem } from '@/api/types';

const FILTER_TABS: Array<{ value: '' | SubOrderStatus; labelKey: string }> = [
  { value: '', labelKey: 'supplier.allStatuses' },
  { value: 'PENDING', labelKey: 'common.status.PENDING' },
  { value: 'CONFIRMED', labelKey: 'common.status.CONFIRMED' },
  { value: 'PREPARING', labelKey: 'common.status.PREPARING' },
  { value: 'READY', labelKey: 'common.status.READY' },
  { value: 'OUT_FOR_DELIVERY', labelKey: 'common.status.OUT_FOR_DELIVERY' },
  { value: 'DELIVERED', labelKey: 'common.status.DELIVERED' },
  { value: 'REJECTED', labelKey: 'common.status.REJECTED' },
  { value: 'CANCELLED', labelKey: 'common.status.CANCELLED' },
];

export function SupplierSubOrdersPage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const statusParam = (searchParams.get('status') ?? '') as '' | SubOrderStatus;
  const [page, setPage] = useState(1);
  const [selectedSubOrderId, setSelectedSubOrderId] = useState<string | null>(null);

  const [rejectTarget, setRejectTarget] = useState<SupplierSubOrderItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const subOrdersQuery = useQuery({
    queryKey: queryKeys.supplierSubOrders({
      status: statusParam || undefined,
      page,
      page_size: 20,
    }),
    queryFn: () =>
      getSupplierSubOrders({
        status: statusParam || undefined,
        page,
        page_size: 20,
      }),
  });

  const subOrders = useMemo(
    () => subOrdersQuery.data?.items ?? [],
    [subOrdersQuery.data?.items],
  );
  const selectedSubOrder = useMemo(
    () => subOrders.find((so) => so.id === selectedSubOrderId) ?? null,
    [subOrders, selectedSubOrderId],
  );

  const transitionMutation = useMutation({
    mutationFn: (input: { id: string; to_status: SubOrderStatus; reason?: string }) =>
      transitionSubOrder(input.id, {
        to_status: input.to_status,
        reason: input.reason ?? null,
      }),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['supplier', 'sub-orders'] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.supplierDashboard }),
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
      ]);
      pushToast({
        tone: 'success',
        title: t('supplier.transitionSuccess', {
          status: t(`common.status.${res.sub_order.status}`),
        }),
      });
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

  const handleTransitionClick = (so: SupplierSubOrderItem, toStatus: SubOrderStatus) => {
    if (toStatus === 'REJECTED') {
      setRejectTarget(so);
      setRejectReason('');
      setRejectError(null);
      return;
    }
    transitionMutation.mutate({ id: so.id, to_status: toStatus });
  };

  const handleConfirmReject = () => {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setRejectError(t('supplier.rejectReasonRequired'));
      return;
    }
    transitionMutation.mutate({
      id: rejectTarget.id,
      to_status: 'REJECTED',
      reason: rejectReason.trim(),
    });
  };

  const getTransitionIcon = (status: SubOrderStatus) => {
    switch (status) {
      case 'CONFIRMED':
        return <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />;
      case 'PREPARING':
        return <Package className="h-4 w-4" strokeWidth={1.75} />;
      case 'READY':
        return <PackageCheck className="h-4 w-4" strokeWidth={1.75} />;
      case 'REJECTED':
      case 'CANCELLED':
        return <XCircle className="h-4 w-4" strokeWidth={1.75} />;
      default:
        return null;
    }
  };

  const columns = useMemo<ColumnDef<SupplierSubOrderItem, unknown>[]>(
    () => [
      {
        id: 'number',
        header: t('supplier.colSubOrderNumber'),
        accessorKey: 'sub_order_number',
        cell: ({ row }) => (
          <span className="font-sora text-sm font-bold text-charcoal">
            <Ltr>{row.original.sub_order_number}</Ltr>
          </span>
        ),
      },
      {
        id: 'customer',
        header: t('supplier.colCustomer'),
        accessorFn: (row) => row.customer.full_name,
        cell: ({ getValue }) => (
          <span className="text-sm text-charcoal">{String(getValue())}</span>
        ),
      },
      {
        id: 'items',
        header: t('supplier.colItems'),
        accessorFn: (row) => row.items.length,
        cell: ({ row }) => (
          <span className="text-xs text-charcoal/80">
            {row.original.items.length} ·{' '}
            {row.original.items
              .slice(0, 2)
              .map((item) => item.product_name_fr)
              .join(', ')}
          </span>
        ),
      },
      {
        id: 'total',
        header: t('supplier.colTotal'),
        accessorKey: 'total_dzd',
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-sora text-sm font-bold text-charcoal tabular-figures">
            {formatDzd(row.original.total_dzd, lang)}
          </span>
        ),
      },
      {
        id: 'status',
        header: t('supplier.colStatus'),
        accessorKey: 'status',
        cell: ({ row }) => <StatusPill status={row.original.status} />,
      },
      {
        id: 'date',
        header: t('supplier.colDate'),
        accessorKey: 'created_at',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-charcoal/70">
            <Ltr>{formatAlgiersDate(row.original.created_at, lang)}</Ltr>
          </span>
        ),
      },
      {
        id: 'actions',
        header: t('supplier.colActions'),
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            variant="secondary"
            size="sm"
            icon={<Eye className="h-3.5 w-3.5" strokeWidth={1.75} />}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedSubOrderId(row.original.id);
            }}
          >
            {t('supplier.viewDetail')}
          </Button>
        ),
      },
    ],
    [lang, t],
  );

  const handleSelectStatus = (next: '' | SubOrderStatus) => {
    setPage(1);
    if (next) {
      setSearchParams({ status: next }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">{t('supplier.subOrdersTitle')}</h1>
        <p className="mt-1 text-sm text-charcoal/70">{t('supplier.subOrdersSubtitle')}</p>
      </div>

      {/* Status filter tabs */}
      <div className="flex flex-wrap gap-1.5">
        {FILTER_TABS.map((tab) => {
          const active = statusParam === tab.value;
          return (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => handleSelectStatus(tab.value)}
              className={cn(
                'min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-semibold transition',
                active
                  ? 'border-olive bg-olive text-cream shadow-rest'
                  : 'border-olive/15 bg-white text-charcoal/80 hover:border-olive/40',
              )}
            >
              {t(tab.labelKey)}
            </button>
          );
        })}
      </div>

      {subOrdersQuery.isError && (
        <ErrorBanner
          message={translateApiError(subOrdersQuery.error)}
          onRetry={() => void subOrdersQuery.refetch()}
        />
      )}

      <DataTable
        data={subOrders}
        columns={columns}
        loading={subOrdersQuery.isLoading}
        page={page}
        pageSize={20}
        total={subOrdersQuery.data?.total ?? 0}
        onPageChange={setPage}
        onRowClick={(row) => setSelectedSubOrderId(row.id)}
        emptyState={
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" strokeWidth={1.75} />}
            title={t('supplier.emptySubOrdersTitle')}
            description={t('supplier.emptySubOrdersBody')}
            action={
              statusParam ? (
                <Button variant="secondary" onClick={() => handleSelectStatus('')}>
                  {t('supplier.resetFilters')}
                </Button>
              ) : undefined
            }
          />
        }
      />

      {/* Detail Drawer */}
      <Drawer
        open={Boolean(selectedSubOrder)}
        onClose={() => setSelectedSubOrderId(null)}
        title={
          selectedSubOrder ? (
            <span className="inline-flex items-center gap-2">
              <Ltr>{selectedSubOrder.sub_order_number}</Ltr>
              <StatusPill status={selectedSubOrder.status} />
            </span>
          ) : (
            t('supplier.subOrderDetailTitle')
          )
        }
        subtitle={
          selectedSubOrder
            ? `${selectedSubOrder.customer.full_name} · ${formatAlgiersDate(selectedSubOrder.created_at, lang)}`
            : undefined
        }
      >
        {selectedSubOrder && (
          <div className="space-y-6">
            <section>
              <h3 className="text-xs font-bold uppercase tracking-wide text-charcoal/70">
                {t('supplier.itemsList')}
              </h3>
              <div className="mt-3 divide-y divide-olive/10 rounded-card-compact border border-olive/10 bg-cream/30">
                {selectedSubOrder.items.map((item) => (
                  <div
                    key={`${item.product_id}-${item.quantity}`}
                    className="flex items-start justify-between gap-3 p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-charcoal">{item.product_name_fr}</p>
                      <p className="mt-0.5 text-xs text-charcoal/70">
                        <Ltr>
                          {item.quantity} {t(`supplier.unitLabel${item.unit_type}`)} ×{' '}
                          {formatDzd(item.unit_price, lang)}
                        </Ltr>
                      </p>
                      {item.is_antigaspi && (
                        <span className="mt-1 inline-flex items-center rounded-full bg-terracotta/12 px-2 py-0.5 text-[11px] font-semibold text-terracotta">
                          Anti-Gaspi -{item.discount_pct}%
                        </span>
                      )}
                    </div>
                    <p className="shrink-0 font-sora text-sm font-bold text-charcoal tabular-figures">
                      {formatDzd(item.line_total, lang)}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between rounded-btn bg-olive/8 px-4 py-3">
                <span className="text-sm font-semibold text-charcoal">{t('supplier.colTotal')}</span>
                <span className="font-sora text-lg font-bold text-olive tabular-figures">
                  {formatDzd(selectedSubOrder.total_dzd, lang)}
                </span>
              </div>
            </section>

            {/* Actions strictly from allowed_transitions */}
            <section>
              <h3 className="text-xs font-bold uppercase tracking-wide text-charcoal/70">
                {t('supplier.availableActions')}
              </h3>
              {selectedSubOrder.allowed_transitions.length === 0 ? (
                <p className="mt-2 rounded-btn border border-olive/10 bg-cream/40 p-3 text-xs text-charcoal/70">
                  {t('supplier.noAllowedActions')}
                </p>
              ) : (
                <div className="mt-3 flex flex-col gap-2">
                  {selectedSubOrder.allowed_transitions.map((nextStatus) => {
                    const isDestructive = nextStatus === 'REJECTED' || nextStatus === 'CANCELLED';
                    return (
                      <Button
                        key={nextStatus}
                        variant={isDestructive ? 'destructive' : 'primary'}
                        size="lg"
                        className="w-full justify-center"
                        icon={getTransitionIcon(nextStatus)}
                        loading={
                          transitionMutation.isPending &&
                          transitionMutation.variables?.id === selectedSubOrder.id &&
                          transitionMutation.variables?.to_status === nextStatus
                        }
                        onClick={() => handleTransitionClick(selectedSubOrder, nextStatus)}
                      >
                        {t(`supplier.transitionTo.${nextStatus}`, {
                          defaultValue: t(`common.status.${nextStatus}`),
                        })}
                      </Button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </Drawer>

      {/* Reject Reason Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => {
          setRejectTarget(null);
          setRejectError(null);
        }}
        dangerHeader
        size="sm"
        title={t('supplier.rejectModalTitle')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              {t('supplier.formCancel')}
            </Button>
            <Button
              variant="destructive"
              loading={transitionMutation.isPending}
              onClick={handleConfirmReject}
            >
              {t('supplier.confirmReject')}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-charcoal/85">
          {t('supplier.rejectModalBody', {
            number: rejectTarget?.sub_order_number ?? '',
          })}
        </p>
        <div className="mt-4">
          <label className="block text-xs font-semibold text-charcoal">
            {t('supplier.rejectReasonLabel')}
          </label>
          <textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => {
              setRejectReason(e.target.value);
              if (rejectError) setRejectError(null);
            }}
            placeholder={t('supplier.rejectReasonPlaceholder')}
            className="mt-1.5 block w-full rounded-btn border border-terracotta/30 bg-white px-3 py-2 text-sm text-charcoal"
          />
          {rejectError && <p className="mt-1 text-xs text-terracotta">{rejectError}</p>}
        </div>
      </Modal>
    </div>
  );
}
