import Decimal from 'decimal.js';
import { http } from 'msw';
import type {
  CartItem,
  CreateOrderRequest,
  Order,
  OrderItem,
  OrderStatus,
  SubOrder,
  SubOrderStatus,
  SubOrderTransitionRequest,
} from '@/api/types';
import { validateQuantity } from '@/lib/quantity';
import { getDb, updateDb } from '@/mocks/db';
import { serializeCart } from '@/mocks/cart';
import { getAuthenticatedUser, jsonError, jsonOk } from '@/mocks/helpers';
import { getSupplierAllowedTransitions } from '@/mocks/handlers/supplier';
import { getWarehouseAllowedTransitions } from '@/mocks/handlers/warehouse';
import type { MockOrderRecord, MockSubOrderRecord } from '@/mocks/seed';

function getCustomer(request: Request) {
  const auth = getAuthenticatedUser(request);
  if (auth.error) return { error: auth.error };
  if (auth.user.role !== 'CUSTOMER') {
    return { error: jsonError(403, 'FORBIDDEN', 'Only customers can manage orders') };
  }
  return { user: auth.user };
}

async function readCreateRequest(request: Request): Promise<CreateOrderRequest | null> {
  try {
    return (await request.json()) as CreateOrderRequest;
  } catch {
    return null;
  }
}

async function readTransitionRequest(request: Request): Promise<SubOrderTransitionRequest | null> {
  try {
    return (await request.json()) as SubOrderTransitionRequest;
  } catch {
    return null;
  }
}

function publicSubOrder(subOrder: MockSubOrderRecord): SubOrder {
  const { order_id: _orderId, supplier_id: _supplierId, ...result } = subOrder;
  return result;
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
    ...result
  } = order;
  return {
    ...result,
    sub_orders: db.subOrders
      .filter((subOrder) => subOrder.order_id === order.id)
      .map(publicSubOrder),
  };
}

function makeDeliveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}

function quantityString(quantity: Decimal, unitType: CartItem['product']['unit_type']): string {
  return unitType === 'UNIT' ? quantity.toFixed(0) : quantity.toFixed(3);
}

function makeOrderItems(items: CartItem[]): {
  items: OrderItem[];
  subtotal: Decimal;
  discount: Decimal;
} {
  let subtotal = new Decimal(0);
  let discount = new Decimal(0);
  const orderItems = items.map((item) => {
    const quantity = new Decimal(item.quantity);
    const unitPrice = new Decimal(item.unit_price);
    const effectivePrice = new Decimal(item.effective_price_dzd);
    const lineSubtotal = unitPrice.mul(quantity);
    const lineDiscount = unitPrice.minus(effectivePrice).mul(quantity);
    const lineTotal = effectivePrice.mul(quantity);

    subtotal = subtotal.plus(lineSubtotal);
    discount = discount.plus(lineDiscount);
    return {
      product_id: item.product.id,
      product_name_fr: item.product.name_fr,
      unit_type: item.product.unit_type,
      quantity: item.quantity,
      unit_price: unitPrice.toFixed(2),
      discount_pct: item.is_antigaspi ? item.product.antigaspi_discount_pct : '0.00',
      discount_applied: lineDiscount.toFixed(2),
      line_total: lineTotal.toFixed(2),
      is_antigaspi: item.is_antigaspi,
    };
  });

  return { items: orderItems, subtotal, discount };
}

function summarizeOrderStatus(subOrders: SubOrderStatus[]): OrderStatus {
  if (subOrders.length > 0 && subOrders.every((status) => status === 'CANCELLED')) {
    return 'CANCELLED';
  }
  if (subOrders.length > 0 && subOrders.every((status) => status === 'DELIVERED')) {
    return 'DELIVERED';
  }
  const summaryOrder: OrderStatus[] = [
    'OUT_FOR_DELIVERY',
    'READY',
    'PREPARING',
    'CONFIRMED',
    'PENDING',
  ];
  return summaryOrder.find((status) => subOrders.includes(status)) ?? 'PENDING';
}

function updateInventoryStatus(inventory: ReturnType<typeof getDb>['inventories'][number]) {
  const available = new Decimal(inventory.available_qty);
  const threshold = new Decimal(inventory.min_threshold);
  inventory.status = available.lte(0)
    ? 'OUT_OF_STOCK'
    : available.lte(threshold)
      ? 'LOW_STOCK'
      : 'AVAILABLE';
}

export const orderHandlers = [
  http.post('*/api/v1/orders', async ({ request }) => {
    const customer = getCustomer(request);
    if (customer.error) return customer.error;
    const idempotencyKey = request.headers.get('Idempotency-Key')?.trim();
    if (!idempotencyKey) return jsonError(400, 'BAD_REQUEST', 'Idempotency-Key header is required');

    const db = getDb();
    const key = `${customer.user.id}:${idempotencyKey}`;
    const existingOrderId = db.idempotencyKeys[key];
    if (existingOrderId) {
      const existingOrder = db.orders.find(
        (order) => order.id === existingOrderId && order.customer_id === customer.user.id,
      );
      if (existingOrder)
        return jsonOk({
          order: publicOrder(db, existingOrder),
          sub_orders: publicOrder(db, existingOrder).sub_orders,
        });
    }

    const body = await readCreateRequest(request);
    if (
      !body ||
      body.payment_method !== 'COD' ||
      !body.delivery_phone?.trim() ||
      (body.address_id === null && !body.delivery_address?.trim())
    ) {
      return jsonError(422, 'VALIDATION_ERROR', 'Invalid checkout details', [
        { field: 'delivery_phone', message: 'Required' },
      ]);
    }

    const cartRecord = db.carts.find((cart) => cart.customer_id === customer.user.id);
    const cart = cartRecord ? serializeCart(db, cartRecord) : null;
    if (!cart || cart.items.length === 0 || cart.wilaya_code === null) {
      return jsonError(409, 'CART_EMPTY', 'Cannot checkout an empty cart');
    }

    const address = body.address_id
      ? db.addresses.find(
          (candidate) =>
            candidate.id === body.address_id && candidate.customer_id === customer.user.id,
        )
      : null;
    if (body.address_id && !address) return jsonError(404, 'NOT_FOUND', 'Address not found');
    if (address && address.wilaya_code !== cart.wilaya_code) {
      return jsonError(409, 'CART_WILAYA_MISMATCH', 'Delivery address belongs to another wilaya', {
        cart_wilaya_code: cart.wilaya_code,
      });
    }

    const warehouse = db.warehouses.find(
      (candidate) =>
        candidate.type === 'LOCAL_WILAYA' &&
        candidate.wilaya_code === cart.wilaya_code &&
        candidate.is_active,
    );
    if (!warehouse) {
      return jsonError(404, 'WILAYA_NOT_SERVED', 'No active local warehouse in this wilaya', {
        wilaya_code: cart.wilaya_code,
      });
    }

    const shortages = cart.items.filter((item) => {
      const product = db.products.find((candidate) => candidate.id === item.product.id);
      return (
        item.problem !== null ||
        !product ||
        !validateQuantity(item.quantity, {
          unitType: item.product.unit_type,
          qtyStep: item.product.qty_step,
          minOrderQty: item.product.min_order_qty,
        })
      );
    });
    if (shortages.length > 0) {
      return jsonError(
        409,
        'INSUFFICIENT_STOCK',
        'Cart contains items that cannot be fulfilled',
        shortages.map((item) => ({
          product_id: item.product.id,
          requested: item.quantity,
          available: item.product.available_qty,
        })),
      );
    }

    const grouped = new Map<string, CartItem[]>();
    for (const item of cart.items) {
      const group = grouped.get(item.product.supplier.id) ?? [];
      group.push(item);
      grouped.set(item.product.supplier.id, group);
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const createdSubOrders: MockSubOrderRecord[] = [];
    let subOrderIndex = 1;
    for (const [supplierId, supplierItems] of grouped) {
      const amounts = makeOrderItems(supplierItems);
      const subOrder: MockSubOrderRecord = {
        id: crypto.randomUUID(),
        order_id: id,
        supplier_id: supplierId,
        sub_order_number: `ZDN-${String(db.nextOrderSeq).padStart(6, '0')}-${subOrderIndex}`,
        supplier: {
          id: supplierId,
          farm_name_fr: supplierItems[0].product.supplier.farm_name_fr,
        },
        status: 'PENDING',
        subtotal_dzd: amounts.subtotal.toFixed(2),
        discount_total_dzd: amounts.discount.toFixed(2),
        total_dzd: amounts.subtotal.minus(amounts.discount).toFixed(2),
        confirmed_at: null,
        ready_at: null,
        delivered_at: null,
        rejection_reason: null,
        allowed_transitions: ['CANCELLED'],
        items: amounts.items,
      };
      createdSubOrders.push(subOrder);
      subOrderIndex += 1;
    }

    const subtotal = new Decimal(cart.subtotal_dzd);
    const discount = new Decimal(cart.discount_total_dzd);
    const deliveryAddress = address?.address ?? body.delivery_address?.trim() ?? '';
    const order: MockOrderRecord = {
      id,
      order_number: `ZDN-${String(db.nextOrderSeq).padStart(6, '0')}`,
      customer_id: customer.user.id,
      wilaya_code: cart.wilaya_code,
      local_warehouse_id: warehouse.id,
      delivery_agent_id: null,
      status: 'PENDING',
      subtotal_dzd: subtotal.toFixed(2),
      discount_total_dzd: discount.toFixed(2),
      delivery_fee_dzd: cart.delivery_fee_dzd,
      total_dzd: new Decimal(cart.total_dzd).toFixed(2),
      payment_method: 'COD',
      delivery_address: deliveryAddress,
      delivery_phone: body.delivery_phone.trim(),
      customer_note: body.customer_note?.trim() || null,
      delivery_code: makeDeliveryCode(),
      delivery_agent: null,
      delivery_failed: false,
      delivery_fail_reason: null,
      pod_photo_url: null,
      created_at: now,
      delivered_at: null,
      sub_orders: createdSubOrders.map(publicSubOrder),
    };

    updateDb((draft) => {
      for (const item of cart.items) {
        const inventory = draft.inventories.find(
          (candidate) =>
            candidate.warehouse_id === warehouse.id && candidate.product_id === item.product.id,
        );
        if (!inventory) throw new Error(`Inventory row missing for product ${item.product.id}`);
        const quantity = new Decimal(item.quantity);
        inventory.available_qty = quantityString(
          new Decimal(inventory.available_qty).minus(quantity),
          item.product.unit_type,
        );
        inventory.reserved_qty = quantityString(
          new Decimal(inventory.reserved_qty).plus(quantity),
          item.product.unit_type,
        );
        updateInventoryStatus(inventory);
      }
      draft.orders.push(order);
      draft.subOrders.push(...createdSubOrders);
      draft.nextOrderSeq += 1;
      draft.idempotencyKeys[key] = order.id;
      const targetCart = draft.carts.find(
        (candidate) => candidate.customer_id === customer.user.id,
      );
      if (targetCart) {
        targetCart.items = [];
        targetCart.wilaya_code = null;
      }
    });

    const result = publicOrder(
      getDb(),
      getDb().orders.find((candidate) => candidate.id === id) ?? order,
    );
    return jsonOk({ order: result, sub_orders: result.sub_orders }, 201);
  }),

  http.get('*/api/v1/orders/my', ({ request }) => {
    const customer = getCustomer(request);
    if (customer.error) return customer.error;
    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('page_size') ?? 20) || 20),
    );
    const status = url.searchParams.get('status');
    let orders = getDb()
      .orders.filter((order) => order.customer_id === customer.user.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    if (status) orders = orders.filter((order) => order.status === status);
    const total = orders.length;
    const items = orders
      .slice((page - 1) * pageSize, page * pageSize)
      .map((order) => publicOrder(getDb(), order));
    return jsonOk({ items, page, page_size: pageSize, total });
  }),

  http.get('*/api/v1/orders/:orderId', ({ request, params }) => {
    const customer = getCustomer(request);
    if (customer.error) return customer.error;
    const order = getDb().orders.find(
      (candidate) => candidate.id === params.orderId && candidate.customer_id === customer.user.id,
    );
    if (!order) return jsonError(404, 'NOT_FOUND', 'Order not found');
    return jsonOk(publicOrder(getDb(), order));
  }),

  http.post('*/api/v1/sub-orders/:subOrderId/transitions', async ({ request, params }) => {
    const auth = getAuthenticatedUser(request);
    if (auth.error) return auth.error;
    const body = await readTransitionRequest(request);
    if (!body?.to_status) {
      return jsonError(422, 'VALIDATION_ERROR', 'to_status is required');
    }

    const db = getDb();
    const subOrder = db.subOrders.find((candidate) => candidate.id === params.subOrderId);
    if (!subOrder) return jsonError(404, 'NOT_FOUND', 'Sub-order not found');
    const order = db.orders.find((candidate) => candidate.id === subOrder.order_id);
    if (!order) return jsonError(404, 'NOT_FOUND', 'Order not found');

    if (auth.user.role === 'SUPPLIER') {
      if (subOrder.supplier_id !== auth.user.id) {
        return jsonError(404, 'NOT_FOUND', 'Sub-order not found');
      }
      const allowed = getSupplierAllowedTransitions(subOrder.status);
      if (!allowed.includes(body.to_status)) {
        return jsonError(409, 'ILLEGAL_TRANSITION', 'Transition not allowed for supplier', {
          from: subOrder.status,
          to: body.to_status,
        });
      }
      if (body.to_status === 'REJECTED' && !body.reason?.trim()) {
        return jsonError(422, 'VALIDATION_ERROR', 'A rejection reason is required');
      }

      const isRejecting = body.to_status === 'REJECTED';
      const inventoryUpdates = isRejecting
        ? subOrder.items.map((item) => {
            const inventory = db.inventories.find(
              (candidate) =>
                candidate.warehouse_id === order.local_warehouse_id &&
                candidate.product_id === item.product_id,
            );
            const reserved = new Decimal(inventory?.reserved_qty ?? '0');
            const quantity = new Decimal(item.quantity);
            return { inventory, reserved, quantity, item };
          })
        : [];
      const inventoryConflict = inventoryUpdates.find(
        ({ inventory, reserved, quantity }) => !inventory || reserved.lt(quantity),
      );
      if (inventoryConflict) {
        return jsonError(
          409,
          'STATE_CONFLICT',
          'Reserved inventory is unavailable for this rejection',
          { product_id: inventoryConflict.item.product_id },
        );
      }

      const now = new Date().toISOString();
      updateDb((draft) => {
        for (const { inventory, reserved, quantity, item } of inventoryUpdates) {
          if (!inventory) throw new Error('Inventory disappeared during supplier rejection');
          const target = draft.inventories.find((candidate) => candidate.id === inventory.id);
          if (!target) throw new Error('Inventory disappeared during supplier rejection');
          target.available_qty = quantityString(
            new Decimal(target.available_qty).plus(quantity),
            item.unit_type,
          );
          target.reserved_qty = quantityString(reserved.minus(quantity), item.unit_type);
          updateInventoryStatus(target);
        }

        const targetSubOrder = draft.subOrders.find((candidate) => candidate.id === subOrder.id);
        if (!targetSubOrder) return;
        targetSubOrder.status = body.to_status;
        if (body.to_status === 'CONFIRMED') targetSubOrder.confirmed_at = now;
        if (body.to_status === 'READY') targetSubOrder.ready_at = now;
        if (body.to_status === 'REJECTED') {
          targetSubOrder.rejection_reason = body.reason?.trim() ?? null;
        }
        targetSubOrder.allowed_transitions = getSupplierAllowedTransitions(body.to_status);

        const targetOrder = draft.orders.find((candidate) => candidate.id === order.id);
        if (!targetOrder) return;
        targetOrder.status = summarizeOrderStatus(
          draft.subOrders
            .filter((candidate) => candidate.order_id === order.id)
            .map((candidate) => candidate.status),
        );
        targetOrder.sub_orders = draft.subOrders
          .filter((candidate) => candidate.order_id === order.id)
          .map(publicSubOrder);
      });

      const updated = getDb().subOrders.find((candidate) => candidate.id === subOrder.id)!;
      const updatedOrder = getDb().orders.find((candidate) => candidate.id === order.id)!;
      return jsonOk({
        sub_order: publicSubOrder(updated),
        order_status: updatedOrder.status,
      });
    }

    if (auth.user.role === 'LOCAL_MGR') {
      const warehouseId = auth.user.assigned_warehouse?.id;
      if (warehouseId && order.local_warehouse_id !== warehouseId) {
        return jsonError(404, 'NOT_FOUND', 'Sub-order not found');
      }
      const allowed = getWarehouseAllowedTransitions(subOrder.status);
      if (!allowed.includes(body.to_status)) {
        return jsonError(409, 'ILLEGAL_TRANSITION', 'Transition not allowed for local warehouse', {
          from: subOrder.status,
          to: body.to_status,
        });
      }

      const now = new Date().toISOString();
      updateDb((draft) => {
        const targetSubOrder = draft.subOrders.find((candidate) => candidate.id === subOrder.id);
        if (!targetSubOrder) return;
        targetSubOrder.status = body.to_status;
        if (body.to_status === 'READY') targetSubOrder.ready_at = now;
        targetSubOrder.allowed_transitions = getWarehouseAllowedTransitions(body.to_status);

        const targetOrder = draft.orders.find((candidate) => candidate.id === order.id);
        if (!targetOrder) return;
        targetOrder.status = summarizeOrderStatus(
          draft.subOrders
            .filter((candidate) => candidate.order_id === order.id)
            .map((candidate) => candidate.status),
        );
        targetOrder.sub_orders = draft.subOrders
          .filter((candidate) => candidate.order_id === order.id)
          .map(publicSubOrder);
      });

      const updated = getDb().subOrders.find((candidate) => candidate.id === subOrder.id)!;
      const updatedOrder = getDb().orders.find((candidate) => candidate.id === order.id)!;
      return jsonOk({
        sub_order: {
          ...publicSubOrder(updated),
          allowed_transitions: getWarehouseAllowedTransitions(updated.status),
        },
        order_status: updatedOrder.status,
      });
    }

    if (auth.user.role !== 'CUSTOMER') {
      return jsonError(403, 'FORBIDDEN', 'Role cannot perform this transition');
    }
    if (body.to_status !== 'CANCELLED') {
      return jsonError(403, 'FORBIDDEN', 'Customers may only cancel an eligible sub-order');
    }
    if (order.customer_id !== auth.user.id) {
      return jsonError(404, 'NOT_FOUND', 'Sub-order not found');
    }
    if (!subOrder.allowed_transitions.includes('CANCELLED')) {
      return jsonError(409, 'ILLEGAL_TRANSITION', 'Sub-order cannot be cancelled', {
        from: subOrder.status,
        to: body.to_status,
      });
    }

    const inventoryUpdates = subOrder.items.map((item) => {
      const inventory = db.inventories.find(
        (candidate) =>
          candidate.warehouse_id === order.local_warehouse_id &&
          candidate.product_id === item.product_id,
      );
      const reserved = new Decimal(inventory?.reserved_qty ?? '0');
      const quantity = new Decimal(item.quantity);
      return { inventory, reserved, quantity, item };
    });
    if (
      inventoryUpdates.some(
        ({ inventory, reserved, quantity }) => !inventory || reserved.lt(quantity),
      )
    ) {
      return jsonError(
        409,
        'STATE_CONFLICT',
        'Reserved stock cannot be released for this sub-order',
      );
    }

    updateDb((draft) => {
      for (const { inventory, reserved, quantity, item } of inventoryUpdates) {
        const target = draft.inventories.find((candidate) => candidate.id === inventory?.id);
        if (!target) throw new Error(`Inventory row missing while cancelling ${subOrder.id}`);
        target.available_qty = quantityString(
          new Decimal(target.available_qty).plus(quantity),
          item.unit_type,
        );
        target.reserved_qty = quantityString(reserved.minus(quantity), item.unit_type);
        updateInventoryStatus(target);
      }

      const targetSubOrder = draft.subOrders.find((candidate) => candidate.id === subOrder.id);
      if (!targetSubOrder) throw new Error(`Sub-order ${subOrder.id} disappeared during update`);
      targetSubOrder.status = 'CANCELLED';
      targetSubOrder.allowed_transitions = [];

      const targetOrder = draft.orders.find((candidate) => candidate.id === order.id);
      if (!targetOrder) throw new Error(`Order ${order.id} disappeared during update`);
      targetOrder.status = summarizeOrderStatus(
        draft.subOrders
          .filter((candidate) => candidate.order_id === order.id)
          .map((candidate) => candidate.status),
      );
      targetOrder.sub_orders = draft.subOrders
        .filter((candidate) => candidate.order_id === order.id)
        .map(publicSubOrder);
    });

    const updated = getDb().subOrders.find((candidate) => candidate.id === subOrder.id);
    if (!updated) throw new Error(`Sub-order ${subOrder.id} missing after update`);
    const updatedOrder = getDb().orders.find((candidate) => candidate.id === order.id);
    if (!updatedOrder) throw new Error(`Order ${order.id} missing after update`);
    return jsonOk({
      sub_order: publicSubOrder(updated),
      order_status: updatedOrder.status,
    });
  }),
];
