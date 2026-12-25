import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { DEMO_IDS } from '@/mocks/seed';
import { getDb, resetDemoData, updateDb } from '@/mocks/db';
import { makeMockJwt } from '@/mocks/helpers';
import { supplierHandlers } from '@/mocks/handlers/supplier';
import { orderHandlers } from '@/mocks/handlers/orders';

const server = setupServer(...supplierHandlers, ...orderHandlers);
const API = 'http://zadna.test/api/v1';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => resetDemoData());
afterEach(() => {
  server.resetHandlers();
  resetDemoData();
});
afterAll(() => server.close());

function supplierHeaders(userId = DEMO_IDS.supplier1) {
  const supplier = getDb().users.find((user) => user.id === userId);
  if (!supplier) throw new Error('Seed supplier not found');
  return {
    Authorization: `Bearer ${makeMockJwt(supplier)}`,
    'Content-Type': 'application/json',
  };
}

describe('Supplier mock API', () => {
  it('creates, updates, and soft-deletes a product', async () => {
    const body = {
      sku: 'TEST-PRD-001',
      name_fr: 'Produit de test',
      name_ar: 'منتج تجريبي',
      description_fr: '',
      description_ar: '',
      category_id: getDb().categories[0].id,
      unit_type: 'WEIGHT_KG',
      base_price_dzd: '100.00',
      qty_step: '0.500',
      min_order_qty: '1.000',
      is_fresh: true,
      antigaspi_stock_threshold: '0.000',
      image_url: '/products/tom-001.jpg',
    };
    const headers = supplierHeaders();
    const createResponse = await fetch(`${API}/suppliers/products`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    expect(createResponse.status).toBe(201);
    const created = await createResponse.json();
    expect(created).toMatchObject({ sku: body.sku, image_url: body.image_url, is_active: true });

    const updateResponse = await fetch(`${API}/suppliers/products/${created.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ base_price_dzd: '125.50', is_active: false }),
    });
    expect(updateResponse.status).toBe(200);
    expect(await updateResponse.json()).toMatchObject({
      base_price_dzd: '125.50',
      is_active: false,
    });

    const deleteResponse = await fetch(`${API}/suppliers/products/${created.id}`, {
      method: 'DELETE',
      headers,
    });
    expect(deleteResponse.status).toBe(200);
    expect(await deleteResponse.json()).toMatchObject({ is_active: false });
  });

  it('rejects invalid product edits without returning a successful no-op', async () => {
    const product = getDb().products.find((item) => item.supplier?.id === DEMO_IDS.supplier1);
    if (!product) throw new Error('Seed supplier product not found');
    const originalPrice = product.base_price_dzd;

    const response = await fetch(`${API}/suppliers/products/${product.id}`, {
      method: 'PATCH',
      headers: supplierHeaders(),
      body: JSON.stringify({ base_price_dzd: '0' }),
    });

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    });
    expect(getDb().products.find((item) => item.id === product.id)?.base_price_dzd).toBe(
      originalPrice,
    );
  });

  it('rejects changing a fractional product to unit-based quantities', async () => {
    const product = getDb().products.find((item) => item.supplier?.id === DEMO_IDS.supplier1);
    if (!product) throw new Error('Seed supplier product not found');

    const response = await fetch(`${API}/suppliers/products/${product.id}`, {
      method: 'PATCH',
      headers: supplierHeaders(),
      body: JSON.stringify({ unit_type: 'UNIT' }),
    });

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    });
    expect(getDb().products.find((item) => item.id === product.id)?.unit_type).toBe('WEIGHT_KG');
  });

  it('prevents suppliers from editing another supplier products', async () => {
    const product = getDb().products.find((item) => item.supplier?.id === DEMO_IDS.supplier2);
    if (!product) throw new Error('Seed second-supplier product not found');

    const response = await fetch(`${API}/suppliers/products/${product.id}`, {
      method: 'PATCH',
      headers: supplierHeaders(),
      body: JSON.stringify({ is_active: false }),
    });

    expect(response.status).toBe(404);
    expect(getDb().products.find((item) => item.id === product.id)?.is_active).toBe(true);
  });

  it('rejects fractional quantities for unit-based products', async () => {
    const response = await fetch(`${API}/suppliers/products`, {
      method: 'POST',
      headers: supplierHeaders(),
      body: JSON.stringify({
        sku: 'TEST-UNIT-001',
        name_fr: 'Produit unité',
        name_ar: 'منتج بالوحدة',
        description_fr: '',
        description_ar: '',
        category_id: getDb().categories[0].id,
        unit_type: 'UNIT',
        base_price_dzd: '100.00',
        qty_step: '0.5',
        min_order_qty: '1',
        is_fresh: true,
        antigaspi_stock_threshold: '0',
        image_url: null,
      }),
    });

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    });
  });

  it('updates a supplier sub-order using its allowed state transition', async () => {
    const subOrder = getDb().subOrders.find((item) => item.supplier_id === DEMO_IDS.supplier1);
    if (!subOrder) throw new Error('Seed supplier sub-order not found');
    updateDb((draft) => {
      const target = draft.subOrders.find((item) => item.id === subOrder.id);
      if (!target) throw new Error('Seed supplier sub-order disappeared');
      target.status = 'PENDING';
      target.allowed_transitions = ['CANCELLED'];
    });

    const response = await fetch(`${API}/sub-orders/${subOrder.id}/transitions`, {
      method: 'POST',
      headers: supplierHeaders(),
      body: JSON.stringify({ to_status: 'CONFIRMED' }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      sub_order: { status: 'CONFIRMED', allowed_transitions: ['PREPARING'] },
    });
  });

  it('does not reject an order when its reserved stock cannot be released', async () => {
    const subOrder = getDb().subOrders.find((item) => item.supplier_id === DEMO_IDS.supplier1);
    if (!subOrder) throw new Error('Seed supplier sub-order not found');
    const order = getDb().orders.find((item) => item.id === subOrder.order_id);
    if (!order) throw new Error('Seed supplier order not found');

    updateDb((draft) => {
      const target = draft.subOrders.find((item) => item.id === subOrder.id);
      if (!target) throw new Error('Seed supplier sub-order disappeared');
      target.status = 'PENDING';
      const inventory = draft.inventories.find(
        (item) =>
          item.warehouse_id === order.local_warehouse_id &&
          item.product_id === target.items[0].product_id,
      );
      if (!inventory) throw new Error('Seed order inventory not found');
      inventory.reserved_qty = '0.000';
    });

    const response = await fetch(`${API}/sub-orders/${subOrder.id}/transitions`, {
      method: 'POST',
      headers: supplierHeaders(),
      body: JSON.stringify({ to_status: 'REJECTED', reason: 'Stock conflict test' }),
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { code: 'STATE_CONFLICT' },
    });
    expect(getDb().subOrders.find((item) => item.id === subOrder.id)?.status).toBe('PENDING');
  });
});
