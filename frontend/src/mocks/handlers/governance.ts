import Decimal from 'decimal.js';
import { http } from 'msw';
import type {
  AdminAnalytics,
  OrderRatingResponse,
  OrderStatus,
  SystemSettings,
  Transfer,
  TransferType,
} from '@/api/types';
import type { OverrideTransferRequest } from '@/api/governance';
import { getDb, updateDb } from '@/mocks/db';
import { getAuthenticatedUser, jsonError, jsonOk } from '@/mocks/helpers';
import { applyReservedOrderStockMovement, planReservedOrderStock } from '@/mocks/orderStock';

function getAdmin(request: Request) {
  const auth = getAuthenticatedUser(request);
  if (auth.error) return { error: auth.error };
  if (auth.user.role !== 'ADMIN') {
    return { error: jsonError(403, 'FORBIDDEN', 'Only administrators can access this resource') };
  }
  return { user: auth.user };
}

export const governanceHandlers = [
  http.get('*/api/v1/admin/analytics', ({ request }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    const db = getDb();
    const ordersByStatus: Partial<Record<OrderStatus, number>> = {};
    let revenue = new Decimal(0);
    let discounts = new Decimal(0);
    const productTotals = new Map<string, { name_fr: string; qty: Decimal }>();

    for (const order of db.orders) {
      ordersByStatus[order.status] = (ordersByStatus[order.status] ?? 0) + 1;
      if (order.status !== 'CANCELLED') {
        revenue = revenue.plus(new Decimal(order.total_dzd));
        discounts = discounts.plus(new Decimal(order.discount_total_dzd));
      }
    }

    for (const so of db.subOrders) {
      if (so.status === 'CANCELLED' || so.status === 'REJECTED') continue;
      for (const item of so.items) {
        const entry = productTotals.get(item.product_id) ?? {
          name_fr: item.product_name_fr,
          qty: new Decimal(0),
        };
        entry.qty = entry.qty.plus(new Decimal(item.quantity));
        productTotals.set(item.product_id, entry);
      }
    }

    const topProducts = Array.from(productTotals.entries())
      .map(([product_id, data]) => ({
        product_id,
        name_fr: data.name_fr,
        quantity: data.qty.toString(),
      }))
      .sort((a, b) => new Decimal(b.quantity).cmp(new Decimal(a.quantity)))
      .slice(0, 5);

    const analytics: AdminAnalytics = {
      orders_by_status: ordersByStatus,
      revenue_dzd: revenue.toFixed(2),
      antigaspi_discount_total_dzd: discounts.toFixed(2),
      top_products: topProducts,
      low_stock_open_alerts: db.alerts.filter((a) => !a.is_resolved).length,
    };

    return jsonOk(analytics);
  }),

  http.get('*/api/v1/admin/settings', ({ request }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;
    return jsonOk(getDb().settings);
  }),

  http.patch('*/api/v1/admin/settings', async ({ request }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    let body: Partial<SystemSettings>;
    try {
      body = (await request.json()) as Partial<SystemSettings>;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const invalidSettings =
      (body.antigaspi_hours !== undefined &&
        (!Number.isInteger(body.antigaspi_hours) || body.antigaspi_hours < 1)) ||
      (body.antigaspi_discount_pct !== undefined &&
        (!Number.isInteger(body.antigaspi_discount_pct) ||
          body.antigaspi_discount_pct < 1 ||
          body.antigaspi_discount_pct > 90)) ||
      (body.delivery_fee_dzd !== undefined &&
        (!Number.isInteger(body.delivery_fee_dzd) || body.delivery_fee_dzd < 0));
    if (invalidSettings) {
      return jsonError(422, 'VALIDATION_ERROR', 'One or more settings values are out of range');
    }

    updateDb((draft) => {
      if (body.antigaspi_hours !== undefined) {
        draft.settings.antigaspi_hours = body.antigaspi_hours;
      }
      if (body.antigaspi_discount_pct !== undefined) {
        draft.settings.antigaspi_discount_pct = body.antigaspi_discount_pct;
      }
      if (body.delivery_fee_dzd !== undefined) {
        draft.settings.delivery_fee_dzd = body.delivery_fee_dzd;
      }
    });

    return jsonOk(getDb().settings);
  }),

  http.post('*/api/v1/admin/orders/:orderId/force-cancel', async ({ request, params }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    const db = getDb();
    const order = db.orders.find((o) => o.id === params.orderId);
    if (!order) return jsonError(404, 'NOT_FOUND', 'Order not found');
    if (order.status === 'DELIVERED') {
      return jsonError(409, 'STATE_CONFLICT', 'Delivered order cannot be force-cancelled');
    }

    let body: { reason?: string } = {};
    try {
      body = (await request.json()) as { reason?: string };
    } catch {
      body = {};
    }
    if (!body.reason?.trim()) {
      return jsonError(422, 'VALIDATION_ERROR', 'Reason is required');
    }

    const activeSubOrders = db.subOrders.filter(
      (subOrder) =>
        subOrder.order_id === order.id &&
        subOrder.status !== 'CANCELLED' &&
        subOrder.status !== 'REJECTED' &&
        subOrder.status !== 'DELIVERED',
    );
    const stockPlan = planReservedOrderStock(db, order, activeSubOrders);
    if (!stockPlan.adjustments) {
      return jsonError(409, 'STATE_CONFLICT', 'Reserved stock cannot be released for this order', {
        product_id: stockPlan.conflictProductId,
      });
    }

    updateDb((draft) => {
      applyReservedOrderStockMovement(draft, stockPlan.adjustments, true);
      const target = draft.orders.find((o) => o.id === order.id);
      if (!target) return;
      target.status = 'CANCELLED';
      for (const so of draft.subOrders.filter((s) => s.order_id === order.id)) {
        if (so.status === 'CANCELLED' || so.status === 'REJECTED' || so.status === 'DELIVERED') {
          continue;
        }
        so.status = 'CANCELLED';
        so.rejection_reason = body.reason!.trim();
        so.allowed_transitions = [];
      }
    });

    const refreshed = getDb().orders.find((o) => o.id === order.id)!;
    const {
      customer_id: _c,
      wilaya_code: _w,
      local_warehouse_id: _lw,
      delivery_agent_id: _da,
      delivery_failed: _df,
      delivery_fail_reason: _dfr,
      pod_photo_url: _pod,
      sub_orders: _subOrders,
      ...rest
    } = refreshed;
    const subOrders = getDb()
      .subOrders.filter((subOrder) => subOrder.order_id === order.id)
      .map(({ order_id: _orderId, supplier_id: _supplierId, ...subOrder }) => subOrder);
    return jsonOk({ ...rest, sub_orders: subOrders });
  }),

  http.post('*/api/v1/admin/transfers/override', async ({ request }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    let body: OverrideTransferRequest;
    try {
      body = (await request.json()) as OverrideTransferRequest;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    if (!body.reason?.trim()) {
      return jsonError(422, 'VALIDATION_ERROR', 'Override reason is required');
    }

    const db = getDb();
    if (body.source_warehouse_id === body.dest_warehouse_id) {
      return jsonError(422, 'VALIDATION_ERROR', 'Source and destination must be different');
    }
    const src = db.warehouses.find((w) => w.id === body.source_warehouse_id);
    const dst = db.warehouses.find((w) => w.id === body.dest_warehouse_id);
    if (!src || !dst) {
      return jsonError(404, 'NOT_FOUND', 'Warehouse or product not found');
    }
    const expectedType: TransferType = dst.type === 'REGIONAL_DC' ? 'RDC_TO_RDC' : 'RDC_TO_LOCAL';
    if (
      src.type !== 'REGIONAL_DC' ||
      body.transfer_type !== expectedType ||
      !Array.isArray(body.items) ||
      body.items.length === 0
    ) {
      return jsonError(422, 'VALIDATION_ERROR', 'Invalid emergency transfer details');
    }

    const transferItems: Transfer['items'] = [];
    for (const item of body.items) {
      if (!item || typeof item.product_id !== 'string' || typeof item.qty_requested !== 'string') {
        return jsonError(
          422,
          'VALIDATION_ERROR',
          'Each transfer item requires a product and quantity',
        );
      }
      let quantity: Decimal;
      try {
        quantity = new Decimal(item.qty_requested);
      } catch {
        return jsonError(422, 'INVALID_QUANTITY', 'Override quantity must be positive');
      }
      if (!quantity.isFinite() || quantity.lte(0)) {
        return jsonError(422, 'INVALID_QUANTITY', 'Override quantity must be positive');
      }
      const product = db.products.find((candidate) => candidate.id === item.product_id);
      if (!product) return jsonError(404, 'NOT_FOUND', 'Warehouse or product not found');
      transferItems.push({
        product: { id: product.id, name_fr: product.name_fr },
        qty_requested: item.qty_requested,
        qty_shipped: null,
        qty_received: null,
      });
    }

    const now = new Date().toISOString();
    const tr: Transfer = {
      id: crypto.randomUUID(),
      transfer_number: `TRF-${String(db.nextTransferSeq).padStart(6, '0')}`,
      transfer_type: body.transfer_type,
      status: 'APPROVED',
      source_warehouse: { id: src.id, code: src.code, name_fr: src.name_fr },
      dest_warehouse: { id: dst.id, code: dst.code, name_fr: dst.name_fr },
      items: transferItems,
      estimated_arrival_at: null,
      created_at: now,
      approved_at: now,
      shipped_at: null,
      received_at: null,
    };

    updateDb((draft) => {
      draft.transfers.push(tr);
      draft.nextTransferSeq += 1;
    });

    return jsonOk(tr, 201);
  }),

  http.post('*/api/v1/orders/:orderId/rating', async ({ request, params }) => {
    const auth = getAuthenticatedUser(request);
    if (auth.error) return auth.error;
    if (auth.user.role !== 'CUSTOMER') {
      return jsonError(403, 'FORBIDDEN', 'Only customers can rate orders');
    }

    const db = getDb();
    const order = db.orders.find((o) => o.id === params.orderId && o.customer_id === auth.user.id);
    if (!order) return jsonError(404, 'NOT_FOUND', 'Order not found');
    if (order.status !== 'DELIVERED') {
      return jsonError(409, 'STATE_CONFLICT', 'Order must be DELIVERED before rating');
    }

    let body: { stars?: number; comment?: string | null };
    try {
      body = (await request.json()) as { stars?: number; comment?: string | null };
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }
    const stars = Number(body.stars);
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
      return jsonError(422, 'VALIDATION_ERROR', 'Stars must be between 1 and 5');
    }

    const rating: OrderRatingResponse = {
      id: crypto.randomUUID(),
      order_id: order.id,
      stars,
      comment: body.comment?.trim() || null,
      created_at: new Date().toISOString(),
    };

    updateDb((draft) => {
      draft.ratings.push(rating);
    });

    return jsonOk(rating, 201);
  }),
];
