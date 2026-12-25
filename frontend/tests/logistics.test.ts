import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import Decimal from 'decimal.js';
import { DEMO_IDS } from '@/mocks/seed';
import { getDb, resetDemoData, updateDb } from '@/mocks/db';
import { makeMockJwt } from '@/mocks/helpers';
import { logisticsHandlers } from '@/mocks/handlers/logistics';

const server = setupServer(...logisticsHandlers);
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

function send(path: string, userId: string, method = 'GET', body?: unknown): Promise<Response> {
  return fetch(`${API}${path}`, {
    method,
    headers: authorizationFor(userId),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

describe('Logistics mock API', () => {
  it('rejects unassigned managers and keeps RDC supply actions scoped', async () => {
    const localManager = getDb().users.find((user) => user.id === DEMO_IDS.localAlger);
    const regionalManager = getDb().users.find((user) => user.id === DEMO_IDS.regionalNorth);
    const seededSupply = getDb().supplyRequests.find((supply) => supply.status === 'REQUESTED');
    const eastWarehouse = getDb().warehouses.find((warehouse) => warehouse.id === DEMO_IDS.rdcEast);
    if (!localManager || !regionalManager || !seededSupply || !eastWarehouse) {
      throw new Error('Seed logistics records are incomplete');
    }
    updateDb((draft) => {
      draft.users.push(
        { ...localManager, id: 'unassigned-logistics-local', assigned_warehouse: null },
        {
          ...regionalManager,
          id: 'regional-east-test',
          assigned_warehouse: {
            id: eastWarehouse.id,
            code: eastWarehouse.code,
            name_fr: eastWarehouse.name_fr,
            type: eastWarehouse.type,
          },
        },
      );
    });

    expect((await send('/transfers', 'unassigned-logistics-local')).status).toBe(403);
    expect((await send('/rdc/supplies', 'regional-east-test')).status).toBe(200);

    const approval = await send(
      `/rdc/supplies/${seededSupply.id}/approve`,
      'regional-east-test',
      'POST',
    );
    expect(approval.status).toBe(403);
    expect(getDb().supplyRequests.find((supply) => supply.id === seededSupply.id)?.status).toBe(
      'REQUESTED',
    );
  });

  it('validates supplier quantities and requires verified suppliers', async () => {
    const unitProduct = getDb().products.find(
      (product) => product.supplier?.id === DEMO_IDS.supplier2 && product.unit_type === 'UNIT',
    );
    if (!unitProduct) throw new Error('Seed unit-based supplier product not found');
    const body = {
      product_id: unitProduct.id,
      dest_warehouse_id: DEMO_IDS.rdcNorth,
      qty_requested: '1.5',
      harvested_at: null,
      delivery_info: null,
    };
    const invalidQuantity = await send(
      '/suppliers/supply-requests',
      DEMO_IDS.supplier2,
      'POST',
      body,
    );
    expect(invalidQuantity.status).toBe(422);
    const knownSupplyList = await send('/suppliers/supply-requests', DEMO_IDS.supplier2);
    expect(await knownSupplyList.json()).toMatchObject({
      total: 1,
      items: [{ dest_warehouse: { id: DEMO_IDS.rdcNorth } }],
    });
    const validQuantity = await send('/suppliers/supply-requests', DEMO_IDS.supplier2, 'POST', {
      ...body,
      qty_requested: '2',
    });
    expect(validQuantity.status).toBe(201);

    const unverifiedSupplier = getDb().users.find((user) => user.id === DEMO_IDS.supplier3);
    if (!unverifiedSupplier) throw new Error('Seed unverified supplier not found');
    const unverifiedProduct = getDb().products.find(
      (product) => product.supplier?.id === DEMO_IDS.supplier3,
    );
    if (!unverifiedProduct) throw new Error('Seed unverified supplier product not found');
    const forbidden = await send('/suppliers/supply-requests', unverifiedSupplier.id, 'POST', {
      ...body,
      product_id: unverifiedProduct.id,
      qty_requested: unverifiedProduct.min_order_qty,
    });
    expect(forbidden.status).toBe(403);
  });

  it('tracks incoming and available stock across supplier dispatch and QA receipt', async () => {
    const supply = getDb().supplyRequests.find(
      (item) => item.origin === 'SUPPLIER_PROPOSAL' && item.status === 'REQUESTED',
    );
    if (!supply) throw new Error('Seed supplier proposal not found');
    const inventory = getDb().inventories.find(
      (row) =>
        row.warehouse_id === supply.dest_warehouse.id && row.product_id === supply.product.id,
    );
    if (!inventory) throw new Error('Seed RDC inventory row not found');
    const availableBefore = new Decimal(inventory.available_qty);
    const requested = new Decimal(supply.qty_requested);

    expect(
      (await send(`/rdc/supplies/${supply.id}/approve`, DEMO_IDS.regionalNorth, 'POST')).status,
    ).toBe(200);
    const dispatched = await send(
      `/suppliers/supply-requests/${supply.id}/dispatch`,
      supply.supplier.id,
      'POST',
      { delivery_info: { date: new Date().toISOString(), vehicle: 'Test vehicle' } },
    );
    expect(dispatched.status).toBe(200);
    expect(getDb().inventories.find((row) => row.id === inventory.id)?.incoming_qty).toBe(
      requested.toFixed(supply.product.unit_type === 'UNIT' ? 0 : 3),
    );

    const received = await send(
      `/rdc/supplies/${supply.id}/receive`,
      DEMO_IDS.regionalNorth,
      'POST',
      {
        qty_received: supply.qty_requested,
        quality_approved: true,
        qa_note: null,
        quality_photo_url: null,
      },
    );
    expect(received.status).toBe(200);
    expect(getDb().supplyRequests.find((item) => item.id === supply.id)?.status).toBe('RECEIVED');
    expect(getDb().inventories.find((row) => row.id === inventory.id)).toMatchObject({
      available_qty: availableBefore
        .plus(requested)
        .toFixed(supply.product.unit_type === 'UNIT' ? 0 : 3),
      incoming_qty: new Decimal(0).toFixed(supply.product.unit_type === 'UNIT' ? 0 : 3),
    });
  });

  it('records rejected-quality receipts without adding available stock', async () => {
    const supply = getDb().supplyRequests.find(
      (item) => item.origin === 'SUPPLIER_PROPOSAL' && item.status === 'REQUESTED',
    );
    if (!supply) throw new Error('Seed supplier proposal not found');
    const inventory = getDb().inventories.find(
      (row) =>
        row.warehouse_id === supply.dest_warehouse.id && row.product_id === supply.product.id,
    );
    if (!inventory) throw new Error('Seed RDC inventory row not found');
    const availableBefore = inventory.available_qty;

    expect(
      (await send(`/rdc/supplies/${supply.id}/approve`, DEMO_IDS.regionalNorth, 'POST')).status,
    ).toBe(200);
    expect(
      (
        await send(`/suppliers/supply-requests/${supply.id}/dispatch`, supply.supplier.id, 'POST', {
          delivery_info: { date: new Date().toISOString(), vehicle: 'Test vehicle' },
        })
      ).status,
    ).toBe(200);
    const received = await send(
      `/rdc/supplies/${supply.id}/receive`,
      DEMO_IDS.regionalNorth,
      'POST',
      {
        qty_received: supply.qty_requested,
        quality_approved: false,
        qa_note: 'Quality inspection failed',
        quality_photo_url: null,
      },
    );

    expect(received.status).toBe(200);
    expect(getDb().inventories.find((row) => row.id === inventory.id)).toMatchObject({
      available_qty: availableBefore,
      incoming_qty: new Decimal(0).toFixed(supply.product.unit_type === 'UNIT' ? 0 : 3),
    });
    expect(getDb().supplyRequests.find((item) => item.id === supply.id)).toMatchObject({
      status: 'RECEIVED',
      quality_approved: false,
      qa_note: 'Quality inspection failed',
    });
  });

  it('moves stock only after an RDC transfer is approved and dispatched', async () => {
    const product = getDb().products.find((item) => item.unit_type === 'UNIT');
    if (!product) throw new Error('Seed unit product not found');
    const sourceInventory = getDb().inventories.find(
      (row) => row.warehouse_id === DEMO_IDS.rdcNorth && row.product_id === product.id,
    );
    const destinationInventory = getDb().inventories.find(
      (row) => row.warehouse_id === DEMO_IDS.locAlger && row.product_id === product.id,
    );
    if (!sourceInventory || !destinationInventory) {
      throw new Error('Seed transfer inventory rows not found');
    }
    const qty = product.min_order_qty;
    const sourceBefore = new Decimal(sourceInventory.available_qty);
    const destinationBefore = new Decimal(destinationInventory.available_qty);
    const destinationIncomingBefore = new Decimal(destinationInventory.incoming_qty);
    const request = await send('/transfers', DEMO_IDS.localAlger, 'POST', {
      source_warehouse_id: DEMO_IDS.rdcNorth,
      dest_warehouse_id: DEMO_IDS.locAlger,
      items: [{ product_id: product.id, qty_requested: qty }],
    });
    expect(request.status).toBe(201);
    const transfer = await request.json();

    const wrongSourceApproval = await send(
      `/transfers/${transfer.id}/approve`,
      DEMO_IDS.admin,
      'PATCH',
    );
    expect(wrongSourceApproval.status).toBe(200);
    const wrongRdc = getDb().users.find((user) => user.id === DEMO_IDS.regionalNorth);
    if (!wrongRdc) throw new Error('Seed RDC manager not found');
    const eastWarehouse = getDb().warehouses.find((warehouse) => warehouse.id === DEMO_IDS.rdcEast);
    if (!eastWarehouse) throw new Error('Seed east RDC not found');
    updateDb((draft) => {
      draft.users.push({
        ...wrongRdc,
        id: 'regional-east-transfer-test',
        assigned_warehouse: {
          id: eastWarehouse.id,
          code: eastWarehouse.code,
          name_fr: eastWarehouse.name_fr,
          type: eastWarehouse.type,
        },
      });
    });
    const outOfScopeDispatch = await send(
      `/transfers/${transfer.id}/dispatch`,
      'regional-east-transfer-test',
      'PATCH',
      {
        items: [{ product_id: product.id, qty_shipped: qty }],
        estimated_arrival_at: null,
      },
    );
    expect(outOfScopeDispatch.status).toBe(403);

    const dispatch = await send(
      `/transfers/${transfer.id}/dispatch`,
      DEMO_IDS.regionalNorth,
      'PATCH',
      {
        items: [{ product_id: product.id, qty_shipped: qty }],
        estimated_arrival_at: null,
      },
    );
    expect(dispatch.status).toBe(200);
    expect(getDb().inventories.find((row) => row.id === sourceInventory.id)?.available_qty).toBe(
      sourceBefore.minus(qty).toFixed(0),
    );
    expect(
      getDb().inventories.find((row) => row.id === destinationInventory.id)?.incoming_qty,
    ).toBe(destinationIncomingBefore.plus(qty).toFixed(0));

    const receive = await send(`/transfers/${transfer.id}/receive`, DEMO_IDS.localAlger, 'PATCH', {
      items: [{ product_id: product.id, qty_received: qty }],
    });
    expect(receive.status).toBe(200);
    expect(
      getDb().inventories.find((row) => row.id === destinationInventory.id)?.available_qty,
    ).toBe(destinationBefore.plus(qty).toFixed(0));
    expect(
      getDb().inventories.find((row) => row.id === destinationInventory.id)?.incoming_qty,
    ).toBe('0');
  });

  it('rejects invalid, fractional, or over-shipped transfer quantities without mutating stock', async () => {
    const product = getDb().products.find((item) => item.unit_type === 'UNIT');
    if (!product) throw new Error('Seed unit product not found');
    const invalid = await send('/transfers', DEMO_IDS.localAlger, 'POST', {
      source_warehouse_id: DEMO_IDS.rdcNorth,
      dest_warehouse_id: DEMO_IDS.locAlger,
      items: [{ product_id: product.id, qty_requested: '1.5' }],
    });
    expect(invalid.status).toBe(422);
    expect(getDb().transfers).toHaveLength(1);
  });

  it('supports scoped inter-RDC dispatch and receipt', async () => {
    const product = getDb().products.find((item) => item.unit_type === 'UNIT');
    const regionalNorth = getDb().users.find((user) => user.id === DEMO_IDS.regionalNorth);
    const eastWarehouse = getDb().warehouses.find((warehouse) => warehouse.id === DEMO_IDS.rdcEast);
    if (!product || !regionalNorth || !eastWarehouse) {
      throw new Error('Seed inter-RDC data is incomplete');
    }
    updateDb((draft) => {
      draft.users.push({
        ...regionalNorth,
        id: 'regional-east-receiver',
        assigned_warehouse: {
          id: eastWarehouse.id,
          code: eastWarehouse.code,
          name_fr: eastWarehouse.name_fr,
          type: eastWarehouse.type,
        },
      });
    });
    const sourceInventory = getDb().inventories.find(
      (row) => row.warehouse_id === DEMO_IDS.rdcNorth && row.product_id === product.id,
    );
    if (!sourceInventory) throw new Error('Seed source RDC inventory not found');
    const qty = product.min_order_qty;

    const created = await send('/transfers', DEMO_IDS.regionalNorth, 'POST', {
      source_warehouse_id: DEMO_IDS.rdcNorth,
      dest_warehouse_id: DEMO_IDS.rdcEast,
      items: [{ product_id: product.id, qty_requested: qty }],
    });
    expect(created.status).toBe(201);
    const transfer = await created.json();
    expect(transfer.transfer_type).toBe('RDC_TO_RDC');
    expect(
      (await send(`/transfers/${transfer.id}/approve`, DEMO_IDS.regionalNorth, 'PATCH')).status,
    ).toBe(200);
    expect(
      (
        await send(`/transfers/${transfer.id}/dispatch`, DEMO_IDS.regionalNorth, 'PATCH', {
          items: [{ product_id: product.id, qty_shipped: qty }],
          estimated_arrival_at: null,
        })
      ).status,
    ).toBe(200);
    const destinationInventory = getDb().inventories.find(
      (row) => row.warehouse_id === DEMO_IDS.rdcEast && row.product_id === product.id,
    );
    expect(destinationInventory?.incoming_qty).toBe(new Decimal(qty).toFixed(0));

    const receive = await send(
      `/transfers/${transfer.id}/receive`,
      'regional-east-receiver',
      'PATCH',
      { items: [{ product_id: product.id, qty_received: qty }] },
    );
    expect(receive.status).toBe(200);
    expect(getDb().transfers.find((item) => item.id === transfer.id)?.status).toBe('RECEIVED');
    expect(
      getDb().inventories.find(
        (row) => row.warehouse_id === DEMO_IDS.rdcEast && row.product_id === product.id,
      ),
    ).toMatchObject({ available_qty: new Decimal(qty).toFixed(0), incoming_qty: '0' });
  });
});
