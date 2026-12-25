import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CheckSquare,
  Columns3,
  List,
  Package,
  PackageCheck,
  Printer,
  Square,
  Truck,
  UserCheck,
} from 'lucide-react';
import {
  assignOrderAgent,
  getWarehouseAgents,
  getWarehouseOrders,
} from '@/api/warehouse';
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
import { formatDzd, type SupportedLang } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { SubOrder, SubOrderStatus, WarehouseOrder } from '@/api/types';

interface SubOrderBoardItem {
  subOrder: SubOrder;
  parentOrder: WarehouseOrder;
}

const BOARD_COLUMNS: Array<'CONFIRMED' | 'PREPARING' | 'READY'> = [
  'CONFIRMED',
  'PREPARING',
  'READY',
];

function isOrderReadyForAssignment(order: WarehouseOrder): boolean {
  return (
    order.status === 'READY' &&
    order.sub_orders.length > 0 &&
    order.sub_orders.every((subOrder) => subOrder.status === 'READY')
  );
}

function checklistItemKey(item: SubOrder['items'][number], index: number): string {
  return `${item.product_id}-${item.quantity}-${index}`;
}

function isPickingChecklistComplete(
  subOrder: SubOrder,
  checkedItems: Record<string, Record<string, boolean>>,
): boolean {
  return subOrder.items.every(
    (item, index) => checkedItems[subOrder.id]?.[checklistItemKey(item, index)],
  );
}

export function WarehouseOrdersPage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [selectedSubOrderId, setSelectedSubOrderId] = useState<string | null>(null);
  const [checkedItems, setCheckedItems] = useState<Record<string, Record<string, boolean>>>({});

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<SubOrderStatus | null>(null);

  const [assignOrderTarget, setAssignOrderTarget] = useState<WarehouseOrder | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string>('');

  const ordersQuery = useQuery({
    queryKey: queryKeys.warehouseOrders({ page: 1, page_size: 50 }),
    queryFn: () => getWarehouseOrders({ page: 1, page_size: 50 }),
  });

  const agentsQuery = useQuery({
    queryKey: queryKeys.warehouseAgents,
    queryFn: getWarehouseAgents,
  });
  const selectedAgent = agentsQuery.data?.find((agent) => agent.id === selectedAgentId);

  const boardItems = useMemo<SubOrderBoardItem[]>(() => {
    const orders = ordersQuery.data?.items ?? [];
    const list: SubOrderBoardItem[] = [];
    for (const order of orders) {
      for (const so of order.sub_orders) {
        if (BOARD_COLUMNS.includes(so.status as 'CONFIRMED' | 'PREPARING' | 'READY')) {
          list.push({ subOrder: so, parentOrder: order });
        }
      }
    }
    return list;
  }, [ordersQuery.data]);

  const selectedEntry = useMemo(
    () => boardItems.find((entry) => entry.subOrder.id === selectedSubOrderId) ?? null,
    [boardItems, selectedSubOrderId],
  );

  const draggingEntry = useMemo(
    () => boardItems.find((entry) => entry.subOrder.id === draggingId) ?? null,
    [boardItems, draggingId],
  );

  const transitionMutation = useMutation({
    mutationFn: (input: { id: string; to_status: SubOrderStatus }) =>
      transitionSubOrder(input.id, { to_status: input.to_status }),
    onSuccess: async (res) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['warehouse', 'orders'] }),
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
      ]);
      pushToast({
        tone: 'success',
        title: t('warehouse.transitionSuccess', {
          status: t(`common.status.${res.sub_order.status}`),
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

  const assignMutation = useMutation({
    mutationFn: (input: { orderId: string; agentId: string }) =>
      assignOrderAgent(input.orderId, input.agentId),
    onSuccess: async (updatedOrder) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['warehouse', 'orders'] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.warehouseAgents }),
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
      ]);
      pushToast({
        tone: 'success',
        title: t('warehouse.agentAssignedSuccess', { order: updatedOrder.order_number }),
      });
      setAssignOrderTarget(null);
      setSelectedAgentId('');
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const toggleCheck = (subOrderId: string, itemKey: string) => {
    setCheckedItems((prev) => ({
      ...prev,
      [subOrderId]: {
        ...(prev[subOrderId] ?? {}),
        [itemKey]: !prev[subOrderId]?.[itemKey],
      },
    }));
  };

  const openAssignModal = (order: WarehouseOrder) => {
    setAssignOrderTarget(order);
    setSelectedAgentId(order.delivery_agent?.id ?? '');
  };

  const handleDropOnColumn = (targetCol: SubOrderStatus) => {
    setDragOverCol(null);
    if (!draggingEntry) return;
    if (
      draggingEntry.subOrder.allowed_transitions.includes(targetCol) &&
      (targetCol !== 'READY' || isPickingChecklistComplete(draggingEntry.subOrder, checkedItems))
    ) {
      transitionMutation.mutate({ id: draggingEntry.subOrder.id, to_status: targetCol });
    }
    setDraggingId(null);
  };

  const listColumns = useMemo<ColumnDef<SubOrderBoardItem, unknown>[]>(
    () => [
      {
        id: 'subOrder',
        header: t('warehouse.colSubOrder'),
        accessorFn: (row) => row.subOrder.sub_order_number,
        cell: ({ row }) => (
          <span className="font-sora text-sm font-bold text-charcoal">
            <Ltr>{row.original.subOrder.sub_order_number}</Ltr>
          </span>
        ),
      },
      {
        id: 'parentOrder',
        header: t('warehouse.colOrder'),
        accessorFn: (row) => row.parentOrder.order_number,
        cell: ({ row }) => (
          <span className="text-xs font-semibold text-charcoal/80">
            <Ltr>{row.original.parentOrder.order_number}</Ltr>
          </span>
        ),
      },
      {
        id: 'customer',
        header: t('warehouse.colCustomer'),
        accessorFn: (row) => row.parentOrder.customer.full_name,
        cell: ({ getValue }) => <span className="text-sm text-charcoal">{String(getValue())}</span>,
      },
      {
        id: 'supplier',
        header: t('warehouse.colSupplier'),
        accessorFn: (row) => row.subOrder.supplier.farm_name_fr,
        cell: ({ getValue }) => (
          <span className="text-xs text-charcoal/80">{String(getValue())}</span>
        ),
      },
      {
        id: 'status',
        header: t('warehouse.colStatus'),
        accessorFn: (row) => row.subOrder.status,
        cell: ({ row }) => <StatusPill status={row.original.subOrder.status} />,
      },
      {
        id: 'cod',
        header: t('warehouse.colCod'),
        accessorFn: (row) => row.parentOrder.total_dzd,
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-sora text-sm font-bold text-charcoal tabular-figures">
            {formatDzd(row.original.parentOrder.total_dzd, lang)}
          </span>
        ),
      },
      {
        id: 'agent',
        header: t('warehouse.colAgent'),
        accessorFn: (row) => row.parentOrder.delivery_agent?.full_name ?? '',
        cell: ({ row }) => {
          const agent = row.original.parentOrder.delivery_agent;
          const canAssign = isOrderReadyForAssignment(row.original.parentOrder);
          return agent ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-green/15 px-2.5 py-0.5 text-xs font-semibold text-charcoal">
              <UserCheck className="h-3 w-3 text-green" strokeWidth={2} />
              {agent.full_name}
            </span>
          ) : canAssign ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openAssignModal(row.original.parentOrder);
              }}
              className="text-xs font-semibold text-olive underline underline-offset-4 hover:text-olive/80"
            >
              {t('warehouse.assignAgent')}
            </button>
          ) : (
            <span className="text-xs text-charcoal/55">{t('warehouse.assignAfterReady')}</span>
          );
        },
      },
      {
        id: 'actions',
        header: t('warehouse.colActions'),
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            variant="secondary"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedSubOrderId(row.original.subOrder.id);
            }}
          >
            {t('warehouse.openChecklist')}
          </Button>
        ),
      },
    ],
    [lang, t],
  );

  const selectedCheckedMap = selectedEntry ? (checkedItems[selectedEntry.subOrder.id] ?? {}) : {};
  const selectedTotalItems = selectedEntry?.subOrder.items.length ?? 0;
  const selectedCheckedCount = selectedEntry
    ? selectedEntry.subOrder.items.filter(
        (item, index) => selectedCheckedMap[checklistItemKey(item, index)],
      ).length
    : 0;
  const selectedChecklistComplete = selectedEntry
    ? isPickingChecklistComplete(selectedEntry.subOrder, checkedItems)
    : false;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">{t('warehouse.ordersTitle')}</h1>
          <p className="mt-1 text-sm text-charcoal/70">{t('warehouse.ordersSubtitle')}</p>
        </div>

        <div className="flex items-center gap-1 rounded-btn bg-white p-1 shadow-rest border border-olive/10">
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={cn(
              'inline-flex min-h-[36px] items-center gap-1.5 rounded-btn px-3 py-1.5 text-xs font-semibold transition',
              viewMode === 'kanban'
                ? 'bg-olive text-cream shadow-rest'
                : 'text-charcoal/75 hover:text-charcoal',
            )}
          >
            <Columns3 className="h-4 w-4" strokeWidth={1.75} />
            <span>{t('warehouse.viewKanban')}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={cn(
              'inline-flex min-h-[36px] items-center gap-1.5 rounded-btn px-3 py-1.5 text-xs font-semibold transition',
              viewMode === 'list'
                ? 'bg-olive text-cream shadow-rest'
                : 'text-charcoal/75 hover:text-charcoal',
            )}
          >
            <List className="h-4 w-4" strokeWidth={1.75} />
            <span>{t('warehouse.viewList')}</span>
          </button>
        </div>
      </div>

      {ordersQuery.isError && (
        <ErrorBanner
          message={translateApiError(ordersQuery.error)}
          onRetry={() => void ordersQuery.refetch()}
        />
      )}
      {agentsQuery.isError && (
        <ErrorBanner
          message={translateApiError(agentsQuery.error)}
          onRetry={() => void agentsQuery.refetch()}
        />
      )}

      {viewMode === 'kanban' ? (
        <>
          <p className="text-xs text-charcoal/65 print:hidden">{t('warehouse.dragHint')}</p>

          {ordersQuery.isLoading ? (
            <div className="grid gap-4 lg:grid-cols-3">
              {BOARD_COLUMNS.map((col) => (
                <div key={col} className="surface-card space-y-3 p-4">
                  <div className="zadna-skeleton h-6 w-32 rounded-md" />
                  <div className="zadna-skeleton h-28 w-full rounded-btn" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-3 print:hidden">
              {BOARD_COLUMNS.map((col) => {
                const colItems = boardItems.filter((item) => item.subOrder.status === col);
                const isDropAllowed = Boolean(
                  draggingEntry &&
                    draggingEntry.subOrder.allowed_transitions.includes(col) &&
                    (col !== 'READY' ||
                      isPickingChecklistComplete(draggingEntry.subOrder, checkedItems)),
                );
                const isHighlighted = dragOverCol === col && isDropAllowed;

                return (
                  <section
                    key={col}
                    onDragOver={(e) => {
                      if (!isDropAllowed) return;
                      e.preventDefault();
                      setDragOverCol(col);
                    }}
                    onDragLeave={() => {
                      if (dragOverCol === col) setDragOverCol(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropOnColumn(col);
                    }}
                    className={cn(
                      'flex min-h-[260px] flex-col rounded-card border bg-white/70 p-4 transition',
                      isHighlighted
                        ? 'border-olive bg-olive/10 ring-2 ring-olive/40'
                        : isDropAllowed
                          ? 'border-dashed border-olive/50'
                          : 'border-olive/10',
                    )}
                  >
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <StatusPill status={col} />
                        <span className="font-sora text-xs font-bold text-charcoal/70 tabular-figures">
                          {colItems.length}
                        </span>
                      </div>
                    </div>

                    {colItems.length === 0 ? (
                      <div className="flex flex-1 items-center justify-center rounded-btn border border-dashed border-olive/15 bg-cream/30 p-4 text-center text-xs text-charcoal/60">
                        {t('warehouse.emptyColumn')}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {colItems.map(({ subOrder, parentOrder }) => {
                          const canDrag = subOrder.allowed_transitions.length > 0;
                          return (
                            <article
                              key={subOrder.id}
                              draggable={canDrag}
                              onDragStart={() => setDraggingId(subOrder.id)}
                              onDragEnd={() => {
                                setDraggingId(null);
                                setDragOverCol(null);
                              }}
                              onClick={() => setSelectedSubOrderId(subOrder.id)}
                              className={cn(
                                'surface-card zadna-card-interactive cursor-pointer space-y-2.5 p-4',
                                canDrag && 'active:cursor-grabbing',
                                draggingId === subOrder.id && 'opacity-60',
                              )}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-sora text-sm font-bold text-charcoal">
                                    <Ltr>{subOrder.sub_order_number}</Ltr>
                                  </p>
                                  <p className="text-[11px] text-charcoal/65">
                                    {t('warehouse.parentOrder')}:{' '}
                                    <Ltr>{parentOrder.order_number}</Ltr>
                                  </p>
                                </div>
                                <span className="shrink-0 rounded-full bg-cream px-2 py-0.5 text-[11px] font-semibold text-charcoal tabular-figures">
                                  {t('warehouse.codLabel')}: {formatDzd(parentOrder.total_dzd, lang)}
                                </span>
                              </div>

                              <div className="text-xs text-charcoal/80">
                                <p className="font-semibold text-charcoal">
                                  {parentOrder.customer.full_name}
                                </p>
                                <p className="text-charcoal/65">
                                  {subOrder.supplier.farm_name_fr} ·{' '}
                                  {t('warehouse.itemsCount', { count: subOrder.items.length })}
                                </p>
                              </div>

                              <div className="flex items-center justify-between gap-2 border-t border-olive/10 pt-2.5">
                                {parentOrder.delivery_agent ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-charcoal">
                                    <UserCheck className="h-3.5 w-3.5 text-green" strokeWidth={2} />
                                    {parentOrder.delivery_agent.full_name}
                                  </span>
                                ) : isOrderReadyForAssignment(parentOrder) ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openAssignModal(parentOrder);
                                    }}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-olive underline underline-offset-2 hover:text-olive/80"
                                  >
                                    <Truck className="h-3.5 w-3.5" strokeWidth={1.75} />
                                    {t('warehouse.assignAgent')}
                                  </button>
                                ) : (
                                  <span className="text-[11px] font-semibold text-charcoal/55">
                                    {t('warehouse.assignAfterReady')}
                                  </span>
                                )}

                                <span className="text-[11px] font-semibold text-olive">
                                  {t('warehouse.openChecklist')}
                                </span>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="print:hidden">
          <DataTable
            data={boardItems}
            columns={listColumns}
            loading={ordersQuery.isLoading}
            onRowClick={(row) => setSelectedSubOrderId(row.subOrder.id)}
            emptyState={
              <EmptyState
                icon={<Package className="h-6 w-6" strokeWidth={1.75} />}
                title={t('warehouse.emptyOrdersTitle')}
                description={t('warehouse.emptyOrdersBody')}
              />
            }
          />
        </div>
      )}

      {/* Picking Checklist & Label Drawer */}
      <Drawer
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedSubOrderId(null)}
        title={
          selectedEntry ? (
            <span className="inline-flex items-center gap-2">
              <Ltr>{selectedEntry.subOrder.sub_order_number}</Ltr>
              <StatusPill status={selectedEntry.subOrder.status} />
            </span>
          ) : (
            t('warehouse.checklistTitle')
          )
        }
        subtitle={
          selectedEntry
            ? `${t('warehouse.parentOrder')} ${selectedEntry.parentOrder.order_number} · ${t('warehouse.codLabel')} ${formatDzd(selectedEntry.parentOrder.total_dzd, lang)}`
            : undefined
        }
      >
        {selectedEntry && (
          <div className="space-y-6">
            {/* Printable label summary */}
            <section className="rounded-card-compact border border-olive/20 bg-cream/40 p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wide text-olive">
                  {t('warehouse.labelTitle')}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="print:hidden"
                  icon={<Printer className="h-3.5 w-3.5" strokeWidth={1.75} />}
                  onClick={() => window.print()}
                >
                  {t('warehouse.printLabel')}
                </Button>
              </div>
              <dl className="mt-3 space-y-1.5 text-xs text-charcoal">
                <div className="flex justify-between gap-2">
                  <dt className="text-charcoal/70">{t('warehouse.customerLabel')}</dt>
                  <dd className="font-semibold">{selectedEntry.parentOrder.customer.full_name}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-charcoal/70">{t('warehouse.phoneLabel')}</dt>
                  <dd>
                    <Ltr>{selectedEntry.parentOrder.customer.phone}</Ltr>
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-charcoal/70">{t('warehouse.addressLabel')}</dt>
                  <dd className="text-end font-medium">
                    {selectedEntry.parentOrder.delivery_address}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-charcoal/70">{t('warehouse.supplierLabel')}</dt>
                  <dd className="font-medium">{selectedEntry.subOrder.supplier.farm_name_fr}</dd>
                </div>
                <div className="flex justify-between gap-2 border-t border-olive/15 pt-2">
                  <dt className="font-bold">{t('warehouse.codLabel')}</dt>
                  <dd className="font-sora text-sm font-bold text-olive tabular-figures">
                    {formatDzd(selectedEntry.parentOrder.total_dzd, lang)}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Local picking checklist */}
            <section>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-charcoal/70">
                  {t('warehouse.checklistTitle')}
                </h3>
                <span className="text-xs font-semibold text-olive tabular-figures">
                  {t('warehouse.checklistProgress', {
                    checked: selectedCheckedCount,
                    total: selectedTotalItems,
                  })}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-charcoal/60">
                {t('warehouse.checklistLocalNote')}
              </p>

              <div className="mt-3 space-y-2">
                {selectedEntry.subOrder.items.map((item, index) => {
                  const key = checklistItemKey(item, index);
                  const checked = Boolean(selectedCheckedMap[key]);
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => toggleCheck(selectedEntry.subOrder.id, key)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-btn border p-3 text-start transition',
                        checked
                          ? 'border-green/40 bg-green/10'
                          : 'border-olive/15 bg-white hover:bg-cream/40',
                      )}
                    >
                      {checked ? (
                        <CheckSquare className="h-5 w-5 shrink-0 text-green" strokeWidth={2} />
                      ) : (
                        <Square className="h-5 w-5 shrink-0 text-charcoal/40" strokeWidth={1.75} />
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            'text-sm font-semibold text-charcoal',
                            checked && 'line-through opacity-70',
                          )}
                        >
                          {item.product_name_fr}
                        </p>
                        <p className="text-xs text-charcoal/70">
                          <Ltr>
                            {item.quantity} {t(`warehouse.unitLabel${item.unit_type}`)}
                          </Ltr>
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Assign agent shortcut */}
            <section className="print:hidden">
              <Button
                variant="secondary"
                className="w-full justify-center"
                icon={<Truck className="h-4 w-4" strokeWidth={1.75} />}
                disabled={!isOrderReadyForAssignment(selectedEntry.parentOrder)}
                onClick={() => openAssignModal(selectedEntry.parentOrder)}
              >
                {!isOrderReadyForAssignment(selectedEntry.parentOrder)
                  ? t('warehouse.assignAfterReady')
                  : selectedEntry.parentOrder.delivery_agent
                  ? `${t('warehouse.changeAgent')} (${selectedEntry.parentOrder.delivery_agent.full_name})`
                  : t('warehouse.assignAgent')}
              </Button>
            </section>

            {/* Transitions strictly from allowed_transitions */}
            <section className="print:hidden">
              <h3 className="text-xs font-bold uppercase tracking-wide text-charcoal/70">
                {t('warehouse.availableActions')}
              </h3>
              {selectedEntry.subOrder.allowed_transitions.length === 0 ? (
                <p className="mt-2 rounded-btn border border-olive/10 bg-cream/40 p-3 text-xs text-charcoal/70">
                  {t('warehouse.noAllowedActions')}
                </p>
              ) : (
                <div className="mt-3 flex flex-col gap-2">
                  {selectedEntry.subOrder.allowed_transitions.includes('READY') &&
                    !selectedChecklistComplete && (
                      <p className="rounded-btn bg-amber/10 p-3 text-xs text-charcoal/75">
                        {t('warehouse.completeChecklistBeforeReady')}
                      </p>
                    )}
                  {selectedEntry.subOrder.allowed_transitions.map((nextStatus) => (
                    <Button
                      key={nextStatus}
                      variant="primary"
                      size="lg"
                      className="w-full justify-center"
                      disabled={nextStatus === 'READY' && !selectedChecklistComplete}
                      icon={
                        nextStatus === 'READY' ? (
                          <PackageCheck className="h-4 w-4" strokeWidth={1.75} />
                        ) : (
                          <Package className="h-4 w-4" strokeWidth={1.75} />
                        )
                      }
                      loading={
                        transitionMutation.isPending &&
                        transitionMutation.variables?.id === selectedEntry.subOrder.id &&
                        transitionMutation.variables?.to_status === nextStatus
                      }
                      onClick={() =>
                        transitionMutation.mutate({
                          id: selectedEntry.subOrder.id,
                          to_status: nextStatus,
                        })
                      }
                    >
                      {t(`warehouse.transitionTo.${nextStatus}`, {
                        defaultValue: t(`common.status.${nextStatus}`),
                      })}
                    </Button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </Drawer>

      {/* Assign Delivery Agent Modal */}
      <Modal
        open={Boolean(assignOrderTarget)}
        onClose={() => {
          setAssignOrderTarget(null);
          setSelectedAgentId('');
        }}
        size="md"
        title={t('warehouse.assignModalTitle')}
        subtitle={
          assignOrderTarget
            ? t('warehouse.assignModalSubtitle', {
                order: assignOrderTarget.order_number,
                cod: formatDzd(assignOrderTarget.total_dzd, lang),
              })
            : undefined
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAssignOrderTarget(null)}>
              {t('warehouse.cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={!selectedAgentId || !selectedAgent?.is_available || agentsQuery.isError}
              loading={assignMutation.isPending}
              onClick={() => {
                if (assignOrderTarget && selectedAgentId) {
                  assignMutation.mutate({
                    orderId: assignOrderTarget.id,
                    agentId: selectedAgentId,
                  });
                }
              }}
            >
              {t('warehouse.confirmAssign')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="rounded-btn border border-olive/15 bg-cream/60 p-3 text-xs text-charcoal/80">
            {t('warehouse.assignModalNote')}
          </div>

          {agentsQuery.isError ? (
            <ErrorBanner
              message={translateApiError(agentsQuery.error)}
              onRetry={() => void agentsQuery.refetch()}
            />
          ) : agentsQuery.isLoading ? (
            <div className="space-y-2">
              <div className="zadna-skeleton h-14 w-full rounded-btn" />
              <div className="zadna-skeleton h-14 w-full rounded-btn" />
            </div>
          ) : (agentsQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={<Truck className="h-6 w-6" strokeWidth={1.75} />}
              title={t('warehouse.noAgentsTitle')}
              description={t('warehouse.noAgentsBody')}
            />
          ) : (
            <div className="space-y-2">
              {(agentsQuery.data ?? []).map((agent) => {
                const selected = selectedAgentId === agent.id;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    disabled={!agent.is_available}
                    onClick={() => setSelectedAgentId(agent.id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-btn border p-3.5 text-start transition',
                      !agent.is_available && 'cursor-not-allowed opacity-65',
                      selected
                        ? 'border-olive bg-olive/10 ring-1 ring-olive'
                        : 'border-olive/15 bg-white hover:bg-cream/40',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-charcoal">{agent.full_name}</p>
                      <p className="text-xs text-charcoal/70">
                        <Ltr>{agent.phone}</Ltr> ·{' '}
                        {t('warehouse.activeDeliveries', { count: agent.active_deliveries })}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold text-charcoal',
                        agent.is_available
                          ? 'border-green/30 bg-green/15'
                          : 'border-amber/35 bg-amber/15',
                      )}
                    >
                      {agent.is_available
                        ? t('warehouse.agentAvailable')
                        : t('warehouse.agentUnavailable')}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
