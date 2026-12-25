import Decimal from 'decimal.js';
import { http } from 'msw';
import type { AssignedDelivery, DeliverySummary, NotificationsResponse } from '@/api/types';
import { getDb, updateDb } from '@/mocks/db';
import { getAuthenticatedUser, jsonError, jsonOk } from '@/mocks/helpers';
import { applyReservedOrderStockMovement, planReservedOrderStock } from '@/mocks/orderStock';

function getDeliveryAgent(request: Request) {
  const auth = getAuthenticatedUser(request);
  if (auth.error) return { error: auth.error };
  if (auth.user.role !== 'DELIVERY_AGENT') {
    return { error: jsonError(403, 'FORBIDDEN', 'Only delivery agents can access this resource') };
  }
  return { user: auth.user };
}

export const deliveryHandlers = [
  http.get('*/api/v1/deliveries/assigned', ({ request }) => {
    const agent = getDeliveryAgent(request);
    if (agent.error) return agent.error;

    const db = getDb();
    const list: AssignedDelivery[] = db.orders
      .filter(
        (o) =>
          o.delivery_agent_id === agent.user.id &&
          (o.status === 'READY' || o.status === 'OUT_FOR_DELIVERY') &&
          !o.delivery_failed,
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((order) => {
        const customer = db.users.find((u) => u.id === order.customer_id);
        const itemsCount = db.subOrders
          .filter((so) => so.order_id === order.id)
          .reduce((acc, so) => acc + so.items.length, 0);
        // Never expose delivery_code to the agent!
        return {
          order_id: order.id,
          order_number: order.order_number,
          status: order.status as 'READY' | 'OUT_FOR_DELIVERY',
          delivery_address: order.delivery_address,
          customer: {
            full_name: customer?.full_name ?? 'Client ZADNA',
            phone: order.delivery_phone || customer?.phone || '',
          },
          items_count: itemsCount,
          total_dzd: order.total_dzd,
          cod_amount_dzd: order.total_dzd,
          payment_method: 'COD',
        };
      });

    return jsonOk(list);
  }),

  http.get('*/api/v1/deliveries/summary', ({ request }) => {
    const agent = getDeliveryAgent(request);
    if (agent.error) return agent.error;

    const db = getDb();
    const myOrders = db.orders.filter((o) => o.delivery_agent_id === agent.user.id);
    const assigned = myOrders.filter(
      (o) => (o.status === 'READY' || o.status === 'OUT_FOR_DELIVERY') && !o.delivery_failed,
    );
    const completed = myOrders.filter((o) => o.status === 'DELIVERED');
    const failed = myOrders.filter((o) => o.delivery_failed);

    let codTotal = new Decimal(0);
    for (const o of completed) {
      codTotal = codTotal.plus(new Decimal(o.total_dzd));
    }

    const summary: DeliverySummary = {
      assigned: assigned.length,
      completed_today: completed.length,
      failed_today: failed.length,
      cod_total_dzd: codTotal.toFixed(2),
    };

    return jsonOk(summary);
  }),

  http.patch('*/api/v1/deliveries/availability', async ({ request }) => {
    const agent = getDeliveryAgent(request);
    if (agent.error) return agent.error;

    let body: { is_available?: boolean };
    try {
      body = (await request.json()) as { is_available?: boolean };
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const next = Boolean(body.is_available);
    updateDb((draft) => {
      const target = draft.users.find((u) => u.id === agent.user.id);
      if (target) target.is_available = next;
    });

    return jsonOk({ is_available: next });
  }),

  http.post('*/api/v1/deliveries/:orderId/start', ({ request, params }) => {
    const agent = getDeliveryAgent(request);
    if (agent.error) return agent.error;

    const db = getDb();
    const order = db.orders.find(
      (o) => o.id === params.orderId && o.delivery_agent_id === agent.user.id,
    );
    if (!order) return jsonError(404, 'NOT_FOUND', 'Order not found');
    const activeSubOrders = db.subOrders.filter(
      (subOrder) =>
        subOrder.order_id === order.id &&
        subOrder.status !== 'CANCELLED' &&
        subOrder.status !== 'REJECTED' &&
        subOrder.status !== 'DELIVERED',
    );
    if (
      order.status !== 'READY' ||
      activeSubOrders.length === 0 ||
      activeSubOrders.some((subOrder) => subOrder.status !== 'READY')
    ) {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Order must be READY to start delivery');
    }

    updateDb((draft) => {
      const target = draft.orders.find((o) => o.id === order.id);
      if (!target) return;
      target.status = 'OUT_FOR_DELIVERY';
      for (const so of draft.subOrders.filter((s) => s.order_id === order.id)) {
        if (so.status === 'READY') so.status = 'OUT_FOR_DELIVERY';
      }
    });

    return jsonOk({ order_id: order.id, status: 'OUT_FOR_DELIVERY' });
  }),

  http.post('*/api/v1/deliveries/:orderId/confirm', async ({ request, params }) => {
    const agent = getDeliveryAgent(request);
    if (agent.error) return agent.error;

    const db = getDb();
    const order = db.orders.find(
      (o) => o.id === params.orderId && o.delivery_agent_id === agent.user.id,
    );
    if (!order) return jsonError(404, 'NOT_FOUND', 'Order not found');
    if (order.status !== 'OUT_FOR_DELIVERY') {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Order must be OUT_FOR_DELIVERY');
    }
    const activeSubOrders = db.subOrders.filter(
      (subOrder) =>
        subOrder.order_id === order.id &&
        subOrder.status !== 'CANCELLED' &&
        subOrder.status !== 'REJECTED' &&
        subOrder.status !== 'DELIVERED',
    );
    if (
      activeSubOrders.length === 0 ||
      activeSubOrders.some((subOrder) => subOrder.status !== 'OUT_FOR_DELIVERY')
    ) {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'All active sub-orders must be OUT_FOR_DELIVERY');
    }

    let body: { delivery_code?: string; pod_photo_url?: string | null };
    try {
      body = (await request.json()) as { delivery_code?: string; pod_photo_url?: string | null };
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const code = (body.delivery_code ?? '').trim().toUpperCase();
    if (!code || code !== (order.delivery_code ?? '').toUpperCase()) {
      return jsonError(422, 'INVALID_DELIVERY_CODE', 'Invalid 6-character delivery code');
    }
    const stockPlan = planReservedOrderStock(db, order, activeSubOrders);
    if (!stockPlan.adjustments) {
      return jsonError(409, 'STATE_CONFLICT', 'Reserved inventory is unavailable for delivery', {
        product_id: stockPlan.conflictProductId,
      });
    }

    const now = new Date().toISOString();
    updateDb((draft) => {
      applyReservedOrderStockMovement(draft, stockPlan.adjustments, false);
      const target = draft.orders.find((o) => o.id === order.id);
      if (!target) return;
      target.status = 'DELIVERED';
      target.delivered_at = now;
      target.pod_photo_url = body.pod_photo_url?.trim() || null;
      for (const so of draft.subOrders.filter((s) => s.order_id === order.id)) {
        if (so.status !== 'CANCELLED' && so.status !== 'REJECTED') {
          so.status = 'DELIVERED';
          so.delivered_at = now;
          so.allowed_transitions = [];
        }
      }
    });

    return jsonOk({ order_id: order.id, status: 'DELIVERED', delivered_at: now });
  }),

  http.post('*/api/v1/deliveries/:orderId/fail', async ({ request, params }) => {
    const agent = getDeliveryAgent(request);
    if (agent.error) return agent.error;

    const db = getDb();
    const order = db.orders.find(
      (o) => o.id === params.orderId && o.delivery_agent_id === agent.user.id,
    );
    if (!order) return jsonError(404, 'NOT_FOUND', 'Order not found');
    if (order.status !== 'OUT_FOR_DELIVERY' || order.delivery_failed) {
      return jsonError(409, 'STATE_CONFLICT', 'Order must be OUT_FOR_DELIVERY to fail');
    }

    let body: { reason?: string };
    try {
      body = (await request.json()) as { reason?: string };
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }
    if (!body.reason?.trim()) {
      return jsonError(422, 'VALIDATION_ERROR', 'Failure reason is required');
    }

    updateDb((draft) => {
      const target = draft.orders.find((o) => o.id === order.id);
      if (!target) return;
      target.delivery_failed = true;
      target.delivery_fail_reason = body.reason!.trim();
    });

    return jsonOk({ order_id: order.id, status: 'FAILED' });
  }),
];

export const notificationHandlers = [
  http.get('*/api/v1/notifications', ({ request }) => {
    const auth = getAuthenticatedUser(request);
    if (auth.error) return auth.error;

    const url = new URL(request.url);
    const unreadOnly = url.searchParams.get('unread_only') === 'true';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('page_size') ?? 20) || 20),
    );

    const allMine = getDb().notifications.filter((n) => n.user_id === auth.user.id);
    const unreadCount = allMine.filter((n) => !n.is_read).length;
    const filtered = unreadOnly ? allMine.filter((n) => !n.is_read) : allMine;
    const total = filtered.length;
    const items = filtered
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice((page - 1) * pageSize, page * pageSize)
      .map(({ user_id: _uid, ...rest }) => rest);

    const response: NotificationsResponse = {
      items,
      page,
      page_size: pageSize,
      total,
      unread_count: unreadCount,
    };
    return jsonOk(response);
  }),

  http.patch('*/api/v1/notifications/:id/read', ({ request, params }) => {
    const auth = getAuthenticatedUser(request);
    if (auth.error) return auth.error;

    const db = getDb();
    const existing = db.notifications.find((n) => n.id === params.id && n.user_id === auth.user.id);
    if (!existing) return jsonError(404, 'NOT_FOUND', 'Notification not found');

    updateDb((draft) => {
      const target = draft.notifications.find((n) => n.id === existing.id);
      if (target) target.is_read = true;
    });

    const { user_id: _uid, ...rest } = existing;
    return jsonOk({ ...rest, is_read: true });
  }),
];
