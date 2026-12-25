import Decimal from 'decimal.js';
import { http } from 'msw';
import type {
  AdminAnalytics,
  OrderRatingResponse,
  OrderStatus,
  SystemSettings,
  Transfer,
} from '@/api/types';
import type { OverrideTransferRequest } from '@/api/governance';
import { getDb, updateDb } from '@/mocks/db';
import { getAuthenticatedUser, jsonError, jsonOk } from '@/mocks/helpers';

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

    updateDb((draft) => {
      if (body.antigaspi_hours !== undefined) {
        draft.settings.antigaspi_hours = Math.max(1, Number(body.antigaspi_hours) || 48);
      }
      if (body.antigaspi_discount_pct !== undefined) {
        draft.settings.antigaspi_discount_pct = Math.min(
          90,
          Math.max(1, Number(body.antigaspi_discount_pct) || 40),
        );
      }
      if (body.delivery_fee_dzd !== undefined) {
        draft.settings.delivery_fee_dzd = Math.max(0, Number(body.delivery_fee_dzd) || 0);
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

    updateDb((draft) => {
      const target = draft.orders.find((o) => o.id === order.id);
      if (!target) return;
      target.status = 'CANCELLED';
      for (const so of draft.subOrders.filter((s) => s.order_id === order.id)) {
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
      ...rest
    } = refreshed;
    return jsonOk(rest);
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
    const src = db.warehouses.find((w) => w.id === body.source_warehouse_id);
    const dst = db.warehouses.find((w) => w.id === body.dest_warehouse_id);
    const prod = db.products.find((p) => p.id === body.product_id);
    if (!src || !dst || !prod) {
      return jsonError(404, 'NOT_FOUND', 'Warehouse or product not found');
    }

    const now = new Date().toISOString();
    const tr: Transfer = {
      id: crypto.randomUUID(),
      transfer_number: `TRF-${String(db.nextTransferSeq).padStart(6, '0')}`,
      transfer_type: dst.type === 'REGIONAL_DC' ? 'RDC_TO_RDC' : 'RDC_TO_LOCAL',
      status: 'APPROVED',
      source_warehouse: { id: src.id, code: src.code, name_fr: src.name_fr },
      dest_warehouse: { id: dst.id, code: dst.code, name_fr: dst.name_fr },
      items: [
        {
          product: { id: prod.id, name_fr: prod.name_fr },
          qty_requested: body.quantity,
          qty_shipped: null,
          qty_received: null,
        },
      ],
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
    const order = db.orders.find(
      (o) => o.id === params.orderId && o.customer_id === auth.user.id,
    );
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
