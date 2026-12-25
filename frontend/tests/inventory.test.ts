import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { DEMO_IDS } from '@/mocks/seed';
import { getDb, resetDemoData, updateDb } from '@/mocks/db';
import { makeMockJwt } from '@/mocks/helpers';
import { inventoryHandlers } from '@/mocks/handlers/inventory';

const server = setupServer(...inventoryHandlers);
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

function adjustInventory(
  userId: string,
  body: { warehouse_id: string; product_id: string; delta_qty: string; reason: string },
) {
  return fetch(`${API}/warehouse/inventory/adjust`, {
    method: 'POST',
    headers: authorizationFor(userId),
    body: JSON.stringify(body),
  });
}

describe('Inventory mock API', () => {
  it('paginates inventory within the assigned local or regional warehouse', async () => {
    const localResponse = await fetch(`${API}/warehouse/inventory?page=1&page_size=20`, {
      headers: authorizationFor(DEMO_IDS.localAlger),
    });
    const localPage = await localResponse.json();
    expect(localResponse.status).toBe(200);
    expect(localPage.total).toBe(23);
    expect(localPage.items).toHaveLength(20);
    expect(
      localPage.items.every(
        (row: { warehouse: { id: string } }) => row.warehouse.id === DEMO_IDS.locAlger,
      ),
    ).toBe(true);

    const rdcResponse = await fetch(`${API}/warehouse/inventory`, {
      headers: authorizationFor(DEMO_IDS.regionalNorth),
    });
    const rdcPage = await rdcResponse.json();
    expect(rdcResponse.status).toBe(200);
    expect(rdcPage.total).toBe(23);
    expect(
      rdcPage.items.every(
        (row: { warehouse: { id: string } }) => row.warehouse.id === DEMO_IDS.rdcNorth,
      ),
    ).toBe(true);
  });

  it('scopes alerts by assigned warehouse and allows admins to filter globally', async () => {
    const seededAlert = getDb().alerts[0];
    if (!seededAlert) throw new Error('Seed alert not found');
    updateDb((draft) => {
      draft.alerts.push({
        ...seededAlert,
        id: 'rdc-inventory-alert',
        warehouse_id: DEMO_IDS.rdcNorth,
      });
    });

    const localResponse = await fetch(`${API}/alerts`, {
      headers: authorizationFor(DEMO_IDS.localAlger),
    });
    const localPage = await localResponse.json();
    expect(localPage.total).toBe(2);
    expect(
      localPage.items.every(
        (alert: { warehouse_id: string }) => alert.warehouse_id === DEMO_IDS.locAlger,
      ),
    ).toBe(true);

    const adminResponse = await fetch(`${API}/alerts?warehouse_id=${DEMO_IDS.rdcNorth}`, {
      headers: authorizationFor(DEMO_IDS.admin),
    });
    const adminPage = await adminResponse.json();
    expect(adminPage.total).toBe(1);
    expect(adminPage.items[0].warehouse_id).toBe(DEMO_IDS.rdcNorth);
  });

  it('rejects unassigned staff and invalid quantity precision', async () => {
    const localManager = getDb().users.find((user) => user.id === DEMO_IDS.localAlger);
    if (!localManager) throw new Error('Seed local manager not found');
    const unassignedManager = {
      ...localManager,
      id: 'unassigned-inventory-manager',
      assigned_warehouse: null,
    };
    updateDb((draft) => draft.users.push(unassignedManager));

    const unassignedResponse = await fetch(`${API}/warehouse/inventory`, {
      headers: authorizationFor(unassignedManager.id),
    });
    expect(unassignedResponse.status).toBe(403);

    const unitRow = getDb().inventories.find(
      (row) => row.warehouse_id === DEMO_IDS.locAlger && row.product.unit_type === 'UNIT',
    );
    const weightRow = getDb().inventories.find(
      (row) => row.warehouse_id === DEMO_IDS.locAlger && row.product.unit_type === 'WEIGHT_KG',
    );
    if (!unitRow || !weightRow) throw new Error('Seed inventory rows not found');

    const fractionalUnit = await adjustInventory(DEMO_IDS.localAlger, {
      warehouse_id: DEMO_IDS.locAlger,
      product_id: unitRow.product_id,
      delta_qty: '0.5',
      reason: 'Physical count',
    });
    expect(fractionalUnit.status).toBe(422);

    const infiniteWeight = await adjustInventory(DEMO_IDS.localAlger, {
      warehouse_id: DEMO_IDS.locAlger,
      product_id: weightRow.product_id,
      delta_qty: 'Infinity',
      reason: 'Physical count',
    });
    expect(infiniteWeight.status).toBe(422);

    const overPrecisionWeight = await adjustInventory(DEMO_IDS.localAlger, {
      warehouse_id: DEMO_IDS.locAlger,
      product_id: weightRow.product_id,
      delta_qty: '0.0001',
      reason: 'Physical count',
    });
    expect(overPrecisionWeight.status).toBe(422);
  });

  it('rejects negative stock and automatically resolves open alerts after a valid adjustment', async () => {
    const lowStockRow = getDb().inventories.find(
      (row) => row.warehouse_id === DEMO_IDS.locAlger && row.status === 'LOW_STOCK',
    );
    if (!lowStockRow) throw new Error('Seed low-stock inventory row not found');
    const alertId = 'inventory-adjustment-alert';
    updateDb((draft) => {
      draft.alerts.push({
        id: alertId,
        warehouse_id: DEMO_IDS.locAlger,
        product: { id: lowStockRow.product_id, name_fr: lowStockRow.product.name_fr },
        alert_type: 'LOW_STOCK',
        message: 'Seed test alert',
        is_resolved: false,
        created_at: new Date().toISOString(),
        resolved_at: null,
      });
    });

    const negativeResponse = await adjustInventory(DEMO_IDS.localAlger, {
      warehouse_id: DEMO_IDS.locAlger,
      product_id: lowStockRow.product_id,
      delta_qty: '-100',
      reason: 'Physical count',
    });
    expect(negativeResponse.status).toBe(409);

    const adjustmentResponse = await adjustInventory(DEMO_IDS.localAlger, {
      warehouse_id: DEMO_IDS.locAlger,
      product_id: lowStockRow.product_id,
      delta_qty: '10',
      reason: 'Physical count',
    });
    expect(adjustmentResponse.status).toBe(200);
    expect(await adjustmentResponse.json()).toMatchObject({
      available_qty: '14.500',
      status: 'AVAILABLE',
    });
    expect(getDb().alerts.find((alert) => alert.id === alertId)).toMatchObject({
      is_resolved: true,
      resolved_at: expect.any(String),
    });
  });

  it('creates replenishment requests once and counts supplier requests for verified products', async () => {
    const rdcLowStock = getDb().inventories.find(
      (row) => row.warehouse_id === DEMO_IDS.rdcNorth && row.product.sku === 'TOM-001',
    );
    if (!rdcLowStock) throw new Error('Seed RDC inventory row not found');
    updateDb((draft) => {
      const row = draft.inventories.find((item) => item.id === rdcLowStock.id);
      if (!row) throw new Error('RDC inventory row not found');
      row.available_qty = '5.000';
      row.status = 'LOW_STOCK';
    });

    const headers = authorizationFor(DEMO_IDS.admin);
    const run = () =>
      fetch(`${API}/admin/replenishment/run`, {
        method: 'POST',
        headers,
      });

    const firstResponse = await run();
    expect(firstResponse.status).toBe(200);
    const firstReport = await firstResponse.json();
    expect(firstReport.checked_rows).toBe(46);
    const autoReplenishmentRequests = getDb().supplyRequests.filter(
      (supply) =>
        supply.dest_warehouse.id === DEMO_IDS.rdcNorth && supply.origin === 'AUTO_REPLENISHMENT',
    );
    expect(firstReport.supply_requests_created).toBe(autoReplenishmentRequests.length);
    expect(autoReplenishmentRequests.length).toBeGreaterThan(0);
    expect(
      getDb().supplyRequests.filter(
        (supply) =>
          supply.product.id === rdcLowStock.product_id &&
          supply.dest_warehouse.id === DEMO_IDS.rdcNorth &&
          supply.origin === 'AUTO_REPLENISHMENT',
      ),
    ).toHaveLength(1);

    const jbenProductId = getDb().products.find((product) => product.sku === 'JBN-001')?.id;
    if (!jbenProductId) throw new Error('Seed Jben product not found');
    expect(
      getDb().transfers.filter((transfer) =>
        transfer.items.some((item) => item.product.id === jbenProductId),
      ),
    ).toHaveLength(1);

    const secondResponse = await run();
    expect(secondResponse.status).toBe(200);
    expect(await secondResponse.json()).toMatchObject({
      transfers_created: 0,
      supply_requests_created: 0,
    });
  });
});
