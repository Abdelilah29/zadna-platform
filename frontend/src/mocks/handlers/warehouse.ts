import { http } from 'msw';
import { z } from 'zod';
import type {
  Order,
  SubOrder,
  SubOrderStatus,
  WarehouseAgent,
  WarehouseOrder,
} from '@/api/types';
import { getDb, updateDb } from '@/mocks/db';
import { getAuthenticatedUser, jsonError, jsonOk } from '@/mocks/helpers';
import type { MockOrderRecord, MockSubOrderRecord } from '@/mocks/seed';

export function getWarehouseAllowedTransitions(status: SubOrderStatus): SubOrderStatus[] {
  switch (status) {
    case 'CONFIRMED':
      return ['PREPARING'];
    case 'PREPARING':
      return ['READY'];
    default:
      return [];
  }
}

const assignAgentBodySchema = z.object({ agent_id: z.string().trim().min(1) }).strict();

function getLocalManager(request: Request) {
  const auth = getAuthenticatedUser(request);
  if (auth.error) return { error: auth.error };
  if (auth.user.role !== 'LOCAL_MGR') {
    return { error: jsonError(403, 'FORBIDDEN', 'Only local warehouse managers can access this') };
  }
  if (auth.user.assigned_warehouse?.type !== 'LOCAL_WILAYA') {
    return {
      error: jsonError(403, 'FORBIDDEN', 'Local warehouse manager has no assigned local warehouse'),
    };
  }
  return { user: auth.user, warehouseId: auth.user.assigned_warehouse.id };
}

function serializeSubOrderForWarehouse(so: MockSubOrderRecord): SubOrder {
  const { order_id: _orderId, supplier_id: _supplierId, ...rest } = so;
  return {
    ...rest,
    allowed_transitions: getWarehouseAllowedTransitions(so.status),
  };
}

function publicOrder(db: ReturnType<typeof getDb>, order: MockOrderRecord): Order {
  const {
    customer_id: _customerId,
    wilaya_code: _wilayaCode,
    local_warehouse_id: _warehouseId,
    delivery_agent_id: _agentId,
    delivery_failed: _failed,
    delivery_fail_reason: _failureReason,
    pod_photo_url: _photo,
    ...rest
  } = order;
  return {
    ...rest,
    sub_orders: db.subOrders
      .filter((so) => so.order_id === order.id)
      .map(serializeSubOrderForWarehouse),
  };
}

export const warehouseHandlers = [
  http.get('*/api/v1/warehouse/orders', ({ request }) => {
    const mgr = getLocalManager(request);
    if (mgr.error) return mgr.error;

    const warehouseId = mgr.warehouseId;
    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('page_size') ?? 50) || 50),
    );
    const statusFilter = url.searchParams.get('status');

    const db = getDb();
    let orders = db.orders
      .filter((o) => o.local_warehouse_id === warehouseId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

    if (statusFilter) {
      orders = orders.filter((o) => o.status === statusFilter);
    }

    const total = orders.length;
    const paged: WarehouseOrder[] = orders
      .slice((page - 1) * pageSize, page * pageSize)
      .map((order) => {
        const customer = db.users.find((u) => u.id === order.customer_id);
        return {
          id: order.id,
          order_number: order.order_number,
          status: order.status,
          customer: {
            full_name: customer?.full_name ?? 'Client ZADNA',
            phone: order.delivery_phone || customer?.phone || '',
          },
          delivery_address: order.delivery_address,
          total_dzd: order.total_dzd,
          delivery_agent: order.delivery_agent,
          sub_orders: db.subOrders
            .filter((so) => so.order_id === order.id)
            .map(serializeSubOrderForWarehouse),
        };
      });

    return jsonOk({ items: paged, page, page_size: pageSize, total });
  }),

  http.get('*/api/v1/warehouse/agents', ({ request }) => {
    const mgr = getLocalManager(request);
    if (mgr.error) return mgr.error;

    const warehouseId = mgr.warehouseId;
    const db = getDb();
    const agents: WarehouseAgent[] = db.users
      .filter(
        (u) =>
          u.role === 'DELIVERY_AGENT' &&
          u.is_active &&
          u.assigned_warehouse?.type === 'LOCAL_WILAYA' &&
          u.assigned_warehouse.id === warehouseId,
      )
      .map((agent) => {
        const activeDeliveries = db.orders.filter(
          (o) =>
            o.delivery_agent_id === agent.id &&
            (o.status === 'READY' || o.status === 'OUT_FOR_DELIVERY'),
        ).length;
        return {
          id: agent.id,
          full_name: agent.full_name,
          phone: agent.phone,
          is_available: Boolean(agent.is_available),
          active_deliveries: activeDeliveries,
        };
      });

    return jsonOk(agents);
  }),

  http.post('*/api/v1/orders/:orderId/assign-agent', async ({ request, params }) => {
    const mgr = getLocalManager(request);
    if (mgr.error) return mgr.error;

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const parsedBody = assignAgentBodySchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return jsonError(422, 'VALIDATION_ERROR', 'Invalid agent assignment', parsedBody.error.issues);
    }

    const db = getDb();
    const warehouseId = mgr.warehouseId;
    const order = db.orders.find(
      (o) => o.id === params.orderId && o.local_warehouse_id === warehouseId,
    );
    if (!order) return jsonError(404, 'NOT_FOUND', 'Order not found');

    const agent = db.users.find(
      (u) =>
        u.id === parsedBody.data.agent_id &&
        u.role === 'DELIVERY_AGENT' &&
        u.is_active &&
        u.assigned_warehouse?.type === 'LOCAL_WILAYA' &&
        u.assigned_warehouse.id === warehouseId,
    );
    if (!agent) return jsonError(404, 'NOT_FOUND', 'Delivery agent not found');
    if (!agent.is_available) {
      return jsonError(409, 'STATE_CONFLICT', 'Delivery agent is not available');
    }

    const orderSubOrders = db.subOrders.filter((so) => so.order_id === order.id);
    if (
      order.status !== 'READY' ||
      orderSubOrders.length === 0 ||
      orderSubOrders.some((so) => so.status !== 'READY')
    ) {
      return jsonError(
        409,
        'STATE_CONFLICT',
        'All sub-orders must be ready before assigning a delivery agent',
      );
    }

    updateDb((draft) => {
      const target = draft.orders.find((o) => o.id === order.id);
      if (!target) throw new Error('Order disappeared during delivery agent assignment');
      target.delivery_agent_id = agent.id;
      target.delivery_agent = {
        id: agent.id,
        full_name: agent.full_name,
        phone: agent.phone,
      };
    });

    const refreshedDb = getDb();
    const updatedOrder = refreshedDb.orders.find((o) => o.id === order.id)!;
    return jsonOk(publicOrder(refreshedDb, updatedOrder));
  }),
];
