import Decimal from 'decimal.js';
import { http } from 'msw';
import type { AlertType, InventoryRow, InventoryStatus } from '@/api/types';
import type { AdjustInventoryRequest, ReplenishmentRunReport } from '@/api/inventory';
import { getDb, updateDb } from '@/mocks/db';
import { getAuthenticatedUser, jsonError, jsonOk } from '@/mocks/helpers';

function getStaff(request: Request) {
  const auth = getAuthenticatedUser(request);
  if (auth.error) return { error: auth.error };
  if (!['LOCAL_MGR', 'REGIONAL_MGR', 'ADMIN'].includes(auth.user.role)) {
    return { error: jsonError(403, 'FORBIDDEN', 'Role cannot access inventory') };
  }
  return { user: auth.user };
}

function serializeInventory(row: ReturnType<typeof getDb>['inventories'][number]): InventoryRow {
  const { product_id: _pid, warehouse_id: _wid, ...rest } = row;
  return rest;
}

export const inventoryHandlers = [
  http.get('*/api/v1/warehouse/inventory', ({ request }) => {
    const staff = getStaff(request);
    if (staff.error) return staff.error;

    const url = new URL(request.url);
    const requestedWhId = url.searchParams.get('warehouse_id');
    const statusFilter = url.searchParams.get('status') as InventoryStatus | null;
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('page_size') ?? 50) || 50),
    );

    const effectiveWhId =
      staff.user.role === 'ADMIN' ? requestedWhId : staff.user.assigned_warehouse?.id;

    let rows = getDb().inventories.slice();
    if (effectiveWhId) {
      rows = rows.filter((r) => r.warehouse_id === effectiveWhId);
    }
    if (statusFilter) {
      rows = rows.filter((r) => r.status === statusFilter);
    }

    const total = rows.length;
    const items = rows
      .sort((a, b) => a.product.name_fr.localeCompare(b.product.name_fr))
      .slice((page - 1) * pageSize, page * pageSize)
      .map(serializeInventory);

    return jsonOk({ items, page, page_size: pageSize, total });
  }),

  http.post('*/api/v1/warehouse/inventory/adjust', async ({ request }) => {
    const staff = getStaff(request);
    if (staff.error) return staff.error;

    let body: AdjustInventoryRequest;
    try {
      body = (await request.json()) as AdjustInventoryRequest;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    if (!body.reason?.trim()) {
      return jsonError(422, 'VALIDATION_ERROR', 'Adjustment reason is required');
    }

    let delta: Decimal;
    try {
      delta = new Decimal(body.delta_qty);
    } catch {
      return jsonError(422, 'INVALID_QUANTITY', 'Invalid delta_qty');
    }
    if (delta.isZero()) {
      return jsonError(422, 'INVALID_QUANTITY', 'delta_qty cannot be 0');
    }

    const targetWhId =
      staff.user.role === 'ADMIN' ? body.warehouse_id : staff.user.assigned_warehouse?.id;
    const db = getDb();
    const row = db.inventories.find(
      (r) => r.warehouse_id === targetWhId && r.product_id === body.product_id,
    );
    if (!row) return jsonError(404, 'NOT_FOUND', 'Inventory row not found');

    const nextQty = new Decimal(row.available_qty).plus(delta);
    if (nextQty.lt(0)) {
      return jsonError(409, 'INSUFFICIENT_STOCK', 'Stock cannot go below zero');
    }

    let updated: InventoryRow | undefined;
    updateDb((draft) => {
      const target = draft.inventories.find((r) => r.id === row.id);
      if (!target) return;
      target.available_qty =
        target.product.unit_type === 'UNIT' ? nextQty.toFixed(0) : nextQty.toFixed(3);
      const threshold = new Decimal(target.min_threshold);
      target.status = nextQty.lte(0)
        ? 'OUT_OF_STOCK'
        : nextQty.lte(threshold)
          ? 'LOW_STOCK'
          : 'AVAILABLE';
      target.updated_at = new Date().toISOString();

      // Auto-resolve or create alerts
      const openAlert = draft.alerts.find(
        (a) =>
          a.warehouse_id === target.warehouse_id &&
          a.product.id === target.product_id &&
          !a.is_resolved &&
          (a.alert_type === 'LOW_STOCK' || a.alert_type === 'OUT_OF_STOCK'),
      );
      if (target.status === 'AVAILABLE' && openAlert) {
        openAlert.is_resolved = true;
        openAlert.resolved_at = new Date().toISOString();
      } else if (target.status !== 'AVAILABLE') {
        const nextType: AlertType = target.status === 'OUT_OF_STOCK' ? 'OUT_OF_STOCK' : 'LOW_STOCK';
        if (openAlert) {
          openAlert.alert_type = nextType;
          openAlert.message = `${target.product.name_fr}: ${target.available_qty} restants (seuil ${target.min_threshold})`;
        } else {
          draft.alerts.push({
            id: crypto.randomUUID(),
            warehouse_id: target.warehouse_id,
            product: { id: target.product_id, name_fr: target.product.name_fr },
            alert_type: nextType,
            message: `${target.product.name_fr}: ${target.available_qty} restants (seuil ${target.min_threshold})`,
            is_resolved: false,
            created_at: new Date().toISOString(),
            resolved_at: null,
          });
        }
      }

      updated = serializeInventory(target);
    });

    return jsonOk(updated ?? serializeInventory(row));
  }),

  http.get('*/api/v1/alerts', ({ request }) => {
    const staff = getStaff(request);
    if (staff.error) return staff.error;

    const url = new URL(request.url);
    const requestedWhId = url.searchParams.get('warehouse_id');
    const alertType = url.searchParams.get('alert_type') as AlertType | null;
    const isResolvedParam = url.searchParams.get('is_resolved');
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('page_size') ?? 50) || 50),
    );

    const effectiveWhId =
      staff.user.role === 'ADMIN' ? requestedWhId : staff.user.assigned_warehouse?.id;

    let items = getDb().alerts.slice();
    if (effectiveWhId) {
      items = items.filter((a) => a.warehouse_id === effectiveWhId);
    }
    if (alertType) {
      items = items.filter((a) => a.alert_type === alertType);
    }
    if (isResolvedParam === 'true') {
      items = items.filter((a) => a.is_resolved);
    } else if (isResolvedParam === 'false') {
      items = items.filter((a) => !a.is_resolved);
    }

    const total = items.length;
    const paged = items
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice((page - 1) * pageSize, page * pageSize);

    return jsonOk({ items: paged, page, page_size: pageSize, total });
  }),

  http.post('*/api/v1/admin/replenishment/run', ({ request }) => {
    const auth = getAuthenticatedUser(request);
    if (auth.error) return auth.error;
    if (auth.user.role !== 'ADMIN') {
      return jsonError(403, 'FORBIDDEN', 'Only admins can run replenishment');
    }

    const db = getDb();
    let lowStockDetected = 0;
    let transfersCreated = 0;
    let supplyRequestsCreated = 0;

    updateDb((draft) => {
      for (const inv of draft.inventories) {
        if (inv.status === 'LOW_STOCK' || inv.status === 'OUT_OF_STOCK') {
          lowStockDetected += 1;
          const wh = draft.warehouses.find((w) => w.id === inv.warehouse_id);
          if (wh?.type === 'LOCAL_WILAYA' && wh.parent_rdc_id) {
            const exists = draft.transfers.some(
              (tr) =>
                tr.dest_warehouse.id === wh.id &&
                tr.status === 'REQUESTED' &&
                tr.items.some((i) => i.product.id === inv.product_id),
            );
            if (!exists) {
              const rdc = draft.warehouses.find((w) => w.id === wh.parent_rdc_id);
              if (rdc) {
                draft.transfers.push({
                  id: crypto.randomUUID(),
                  transfer_number: `TRF-${String(draft.nextTransferSeq).padStart(6, '0')}`,
                  transfer_type: 'RDC_TO_LOCAL',
                  status: 'REQUESTED',
                  source_warehouse: { id: rdc.id, code: rdc.code, name_fr: rdc.name_fr },
                  dest_warehouse: { id: wh.id, code: wh.code, name_fr: wh.name_fr },
                  items: [
                    {
                      product: { id: inv.product_id, name_fr: inv.product.name_fr },
                      qty_requested: inv.reorder_qty,
                      qty_shipped: null,
                      qty_received: null,
                    },
                  ],
                  estimated_arrival_at: null,
                  created_at: new Date().toISOString(),
                  approved_at: null,
                  shipped_at: null,
                  received_at: null,
                });
                draft.nextTransferSeq += 1;
                transfersCreated += 1;
              }
            }
          } else if (wh?.type === 'REGIONAL_DC') {
            supplyRequestsCreated += 0;
          }
        }
      }
    });

    const report: ReplenishmentRunReport = {
      checked_rows: db.inventories.length,
      low_stock_detected: lowStockDetected,
      transfers_created: transfersCreated,
      supply_requests_created: supplyRequestsCreated,
    };

    return jsonOk(report);
  }),
];
