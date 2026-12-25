// @vitest-environment node

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import Decimal from 'decimal.js';
import { setupServer } from 'msw/node';
import { DEMO_IDS } from '@/mocks/seed';
import { getDb, resetDemoData, updateDb } from '@/mocks/db';
import { makeMockJwt } from '@/mocks/helpers';
import { addressHandlers } from '@/mocks/handlers/cart';
import { deliveryHandlers, notificationHandlers } from '@/mocks/handlers/delivery';
import { governanceHandlers } from '@/mocks/handlers/governance';

const server = setupServer(
  ...addressHandlers,
  ...deliveryHandlers,
  ...notificationHandlers,
  ...governanceHandlers,
);
const API = 'http://zadna.test/api/v1';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => resetDemoData());
afterEach(() => {
  server.resetHandlers();
  resetDemoData();
});
afterAll(() => server.close());

function authorizationFor(userId: string) {
  const user = getDb().users.find((candidate) => candidate.id === userId);
  if (!user) throw new Error(`Seed user ${userId} not found`);
  return { Authorization: `Bearer ${makeMockJwt(user)}`, 'Content-Type': 'application/json' };
}

function send(path: string, userId: string, method = 'GET', body?: unknown) {
  return fetch(`${API}${path}`, {
    method,
    headers: authorizationFor(userId),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function assignDeliveryOrder(status: 'READY' | 'OUT_FOR_DELIVERY') {
  const orderId = getDb().orders[0]?.id;
  if (!orderId) throw new Error('Seed order not found');
  updateDb((draft) => {
    const order = draft.orders.find((candidate) => candidate.id === orderId);
    if (!order) throw new Error(`Order ${orderId} not found`);
    order.delivery_agent_id = DEMO_IDS.agent;
    order.status = status;
    for (const subOrder of draft.subOrders.filter((candidate) => candidate.order_id === orderId)) {
      subOrder.status = status;
    }
  });
  return orderId;
}

function localStockSnapshot() {
  return new Map(
    getDb()
      .inventories.filter((inventory) => inventory.warehouse_id === DEMO_IDS.locAlger)
      .map((inventory) => [
        inventory.product_id,
        {
          available: new Decimal(inventory.available_qty),
          reserved: new Decimal(inventory.reserved_qty),
        },
      ]),
  );
}

describe('P10-P12 supported workflows', () => {
  it('creates saved customer addresses and validates their required fields', async () => {
    const invalid = await send('/addresses', DEMO_IDS.customer, 'POST', {
      label: 'Home',
      wilaya_code: 16,
      address: '',
      phone: '0550123456',
    });
    expect(invalid.status).toBe(422);

    const created = await send('/addresses', DEMO_IDS.customer, 'POST', {
      label: 'Bureau',
      wilaya_code: 16,
      address: '8 rue des Oliviers, Alger',
      phone: '0550123456',
    });
    expect(created.status).toBe(201);
    const address = await created.json();
    expect(address).toMatchObject({
      label: 'Bureau',
      wilaya_code: 16,
      address: '8 rue des Oliviers, Alger',
      phone: '0550123456',
    });
    expect(address.customer_id).toBeUndefined();
    expect((await send('/addresses', DEMO_IDS.customer)).status).toBe(200);
    expect((await send('/addresses', DEMO_IDS.supplier1, 'POST', address)).status).toBe(403);
  });

  it('marks only the authenticated user’s notifications as read', async () => {
    const response = await send('/notifications?page=1&page_size=20', DEMO_IDS.customer);
    expect(response.status).toBe(200);
    const notifications = await response.json();
    const unread = notifications.items.find(
      (notification: { is_read: boolean }) => !notification.is_read,
    );
    if (!unread) throw new Error('Unread customer notification not seeded');

    const marked = await send(`/notifications/${unread.id}/read`, DEMO_IDS.customer, 'PATCH');
    expect(marked.status).toBe(200);
    expect(await marked.json()).toMatchObject({ id: unread.id, is_read: true });
    expect(
      (await send(`/notifications/${unread.id}/read`, DEMO_IDS.supplier1, 'PATCH')).status,
    ).toBe(404);
  });

  it('keeps delivery confirmation online-only, hides customer codes, and completes the valid path', async () => {
    const orderId = assignDeliveryOrder('READY');
    const stockBefore = localStockSnapshot();
    const deliveriesResponse = await send('/deliveries/assigned', DEMO_IDS.agent);
    expect(deliveriesResponse.status).toBe(200);
    const deliveries = await deliveriesResponse.json();
    expect(deliveries[0]).toMatchObject({ order_id: orderId, status: 'READY' });
    expect(deliveries[0].delivery_code).toBeUndefined();

    const prematureConfirmation = await send(
      `/deliveries/${orderId}/confirm`,
      DEMO_IDS.agent,
      'POST',
      { delivery_code: '7K2P9X' },
    );
    expect(prematureConfirmation.status).toBe(409);

    const started = await send(`/deliveries/${orderId}/start`, DEMO_IDS.agent, 'POST');
    expect(started.status).toBe(200);
    const wrongCode = await send(`/deliveries/${orderId}/confirm`, DEMO_IDS.agent, 'POST', {
      delivery_code: '000000',
    });
    expect(wrongCode.status).toBe(422);

    const confirmed = await send(`/deliveries/${orderId}/confirm`, DEMO_IDS.agent, 'POST', {
      delivery_code: '7K2P9X',
      pod_photo_url: null,
    });
    expect(confirmed.status).toBe(200);
    expect(await confirmed.json()).toMatchObject({
      order_id: orderId,
      status: 'DELIVERED',
      delivered_at: expect.any(String),
    });
    expect(getDb().orders.find((order) => order.id === orderId)?.status).toBe('DELIVERED');
    for (const subOrder of getDb().subOrders.filter(
      (candidate) => candidate.order_id === orderId,
    )) {
      for (const item of subOrder.items) {
        const before = stockBefore.get(item.product_id);
        const after = getDb().inventories.find(
          (inventory) =>
            inventory.warehouse_id === DEMO_IDS.locAlger &&
            inventory.product_id === item.product_id,
        );
        if (!before || !after) throw new Error('Seed reserved inventory row not found');
        const quantity = new Decimal(item.quantity);
        expect(new Decimal(after.available_qty).eq(before.available)).toBe(true);
        expect(new Decimal(after.reserved_qty).eq(before.reserved.minus(quantity))).toBe(true);
      }
    }
  });

  it('allows failure reporting only after the delivery has started', async () => {
    const orderId = assignDeliveryOrder('READY');
    const earlyFailure = await send(`/deliveries/${orderId}/fail`, DEMO_IDS.agent, 'POST', {
      reason: 'Client absent',
    });
    expect(earlyFailure.status).toBe(409);

    updateDb((draft) => {
      const order = draft.orders.find((candidate) => candidate.id === orderId);
      if (!order) throw new Error(`Order ${orderId} not found`);
      order.status = 'OUT_FOR_DELIVERY';
    });
    const failure = await send(`/deliveries/${orderId}/fail`, DEMO_IDS.agent, 'POST', {
      reason: 'Client absent',
    });
    expect(failure.status).toBe(200);
    expect(getDb().orders.find((order) => order.id === orderId)).toMatchObject({
      delivery_failed: true,
      delivery_fail_reason: 'Client absent',
    });
  });

  it('restricts admin analytics and rejects out-of-range settings', async () => {
    const forbiddenAnalytics = await send('/admin/analytics', DEMO_IDS.customer);
    expect(forbiddenAnalytics.status).toBe(403);

    const analytics = await send('/admin/analytics', DEMO_IDS.admin);
    expect(analytics.status).toBe(200);
    expect(await analytics.json()).toMatchObject({
      orders_by_status: { PENDING: 1 },
      revenue_dzd: expect.any(String),
      top_products: expect.any(Array),
    });

    const invalidSettings = await send('/admin/settings', DEMO_IDS.admin, 'PATCH', {
      antigaspi_hours: -10,
      antigaspi_discount_pct: 120,
      delivery_fee_dzd: -50,
    });
    expect(invalidSettings.status).toBe(422);
    expect(getDb().settings).toMatchObject({
      antigaspi_hours: 48,
      antigaspi_discount_pct: 40,
      delivery_fee_dzd: 300,
    });

    const updatedSettings = await send('/admin/settings', DEMO_IDS.admin, 'PATCH', {
      antigaspi_hours: 36,
      antigaspi_discount_pct: 30,
      delivery_fee_dzd: 250,
    });
    expect(updatedSettings.status).toBe(200);
    expect(await updatedSettings.json()).toMatchObject({
      antigaspi_hours: 36,
      antigaspi_discount_pct: 30,
      delivery_fee_dzd: 250,
    });
  });

  it('force-cancels an order and its sub-orders only with an administrator reason', async () => {
    const orderId = getDb().orders[0]?.id;
    if (!orderId) throw new Error('Seed order not found');
    const stockBefore = localStockSnapshot();

    const forbidden = await send(
      `/admin/orders/${orderId}/force-cancel`,
      DEMO_IDS.customer,
      'POST',
      { reason: 'Duplicate order' },
    );
    expect(forbidden.status).toBe(403);

    const missingReason = await send(
      `/admin/orders/${orderId}/force-cancel`,
      DEMO_IDS.admin,
      'POST',
      { reason: '   ' },
    );
    expect(missingReason.status).toBe(422);

    const cancelled = await send(`/admin/orders/${orderId}/force-cancel`, DEMO_IDS.admin, 'POST', {
      reason: 'Duplicate order',
    });
    expect(cancelled.status).toBe(200);
    const cancelledOrder = await cancelled.json();
    expect(cancelledOrder.sub_orders).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ status: 'CANCELLED', rejection_reason: 'Duplicate order' }),
      ]),
    );
    expect(getDb().orders.find((order) => order.id === orderId)?.status).toBe('CANCELLED');
    expect(getDb().subOrders.filter((order) => order.order_id === orderId)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ status: 'CANCELLED', rejection_reason: 'Duplicate order' }),
      ]),
    );
    for (const subOrder of getDb().subOrders.filter(
      (candidate) => candidate.order_id === orderId,
    )) {
      for (const item of subOrder.items) {
        const before = stockBefore.get(item.product_id);
        const after = getDb().inventories.find(
          (inventory) =>
            inventory.warehouse_id === DEMO_IDS.locAlger &&
            inventory.product_id === item.product_id,
        );
        if (!before || !after) throw new Error('Seed reserved inventory row not found');
        const quantity = new Decimal(item.quantity);
        expect(new Decimal(after.available_qty).eq(before.available.plus(quantity))).toBe(true);
        expect(new Decimal(after.reserved_qty).eq(before.reserved.minus(quantity))).toBe(true);
      }
    }

    updateDb((draft) => {
      const order = draft.orders.find((candidate) => candidate.id === orderId);
      if (!order) throw new Error(`Order ${orderId} not found`);
      order.status = 'DELIVERED';
    });
    expect(
      (
        await send(`/admin/orders/${orderId}/force-cancel`, DEMO_IDS.admin, 'POST', {
          reason: 'Already delivered',
        })
      ).status,
    ).toBe(409);
  });

  it('rejects invalid emergency overrides and creates valid overrides already approved', async () => {
    const product = getDb().products[0];
    if (!product) throw new Error('Seed product not found');
    const body = {
      transfer_type: 'RDC_TO_RDC',
      source_warehouse_id: DEMO_IDS.rdcNorth,
      dest_warehouse_id: DEMO_IDS.rdcEast,
      items: [{ product_id: product.id, qty_requested: '2' }],
      reason: 'Urgent local shortage',
    };

    const sameWarehouse = await send('/admin/transfers/override', DEMO_IDS.admin, 'POST', {
      ...body,
      dest_warehouse_id: body.source_warehouse_id,
    });
    expect(sameWarehouse.status).toBe(422);
    const zeroQuantity = await send('/admin/transfers/override', DEMO_IDS.admin, 'POST', {
      ...body,
      items: [{ product_id: product.id, qty_requested: '0' }],
    });
    expect(zeroQuantity.status).toBe(422);

    const created = await send('/admin/transfers/override', DEMO_IDS.admin, 'POST', body);
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({
      status: 'APPROVED',
      source_warehouse: { id: DEMO_IDS.rdcNorth },
      dest_warehouse: { id: DEMO_IDS.rdcEast },
      items: [{ qty_requested: '2' }],
    });
  });

  it('accepts customer ratings only for delivered orders', async () => {
    const orderId = getDb().orders[0]?.id;
    if (!orderId) throw new Error('Seed order not found');
    const premature = await send(`/orders/${orderId}/rating`, DEMO_IDS.customer, 'POST', {
      stars: 5,
      comment: null,
    });
    expect(premature.status).toBe(409);

    updateDb((draft) => {
      const order = draft.orders.find((candidate) => candidate.id === orderId);
      if (!order) throw new Error(`Order ${orderId} not found`);
      order.status = 'DELIVERED';
    });
    const rating = await send(`/orders/${orderId}/rating`, DEMO_IDS.customer, 'POST', {
      stars: 5,
      comment: 'Très bonne livraison',
    });
    expect(rating.status).toBe(201);
    expect(await rating.json()).toMatchObject({
      order_id: orderId,
      stars: 5,
      comment: 'Très bonne livraison',
    });
  });
});
