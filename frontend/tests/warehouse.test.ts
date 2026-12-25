import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { DEMO_IDS } from '@/mocks/seed';
import { getDb, resetDemoData, updateDb } from '@/mocks/db';
import { makeMockJwt } from '@/mocks/helpers';
import { orderHandlers } from '@/mocks/handlers/orders';
import { warehouseHandlers } from '@/mocks/handlers/warehouse';

const server = setupServer(...orderHandlers, ...warehouseHandlers);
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

describe('Local warehouse mock API', () => {
  it('limits order and agent queries to the manager’s assigned warehouse', async () => {
    const order = getDb().orders[0];
    updateDb((draft) => {
      draft.orders.push({
        ...order,
        id: 'foreign-warehouse-order',
        order_number: 'ZDN-FOREIGN',
        local_warehouse_id: DEMO_IDS.locBlida,
        sub_orders: [],
      });
    });

    const headers = authorizationFor(DEMO_IDS.localAlger);
    const ordersResponse = await fetch(`${API}/warehouse/orders`, { headers });
    const agentsResponse = await fetch(`${API}/warehouse/agents`, { headers });

    expect(ordersResponse.status).toBe(200);
    expect((await ordersResponse.json()).items).toHaveLength(1);
    expect(agentsResponse.status).toBe(200);
    expect((await agentsResponse.json()).map((agent: { id: string }) => agent.id)).toEqual([
      DEMO_IDS.agent,
    ]);
  });

  it('denies non-warehouse users and local managers without an assignment', async () => {
    const localManager = getDb().users.find((user) => user.id === DEMO_IDS.localAlger);
    if (!localManager) throw new Error('Seed local manager not found');
    const unassignedManager = {
      ...localManager,
      id: 'unassigned-local-manager',
      assigned_warehouse: null,
    };
    updateDb((draft) => {
      draft.users.push(unassignedManager);
    });

    const customerResponse = await fetch(`${API}/warehouse/orders`, {
      headers: authorizationFor(DEMO_IDS.customer),
    });
    const unassignedResponse = await fetch(`${API}/warehouse/orders`, {
      headers: authorizationFor(unassignedManager.id),
    });

    expect(customerResponse.status).toBe(403);
    expect(unassignedResponse.status).toBe(403);
  });

  it('allows preparation and ready transitions but never dispatches an order', async () => {
    const subOrder = getDb().subOrders[0];
    updateDb((draft) => {
      const target = draft.subOrders.find((candidate) => candidate.id === subOrder.id);
      if (!target) throw new Error('Seed sub-order not found');
      target.status = 'CONFIRMED';
    });

    const headers = authorizationFor(DEMO_IDS.localAlger);
    const preparingResponse = await fetch(`${API}/sub-orders/${subOrder.id}/transitions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ to_status: 'PREPARING' }),
    });
    expect(preparingResponse.status).toBe(200);

    const readyResponse = await fetch(`${API}/sub-orders/${subOrder.id}/transitions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ to_status: 'READY' }),
    });
    expect(readyResponse.status).toBe(200);

    const dispatchResponse = await fetch(`${API}/sub-orders/${subOrder.id}/transitions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ to_status: 'OUT_FOR_DELIVERY' }),
    });

    expect(dispatchResponse.status).toBe(409);
    expect(await dispatchResponse.json()).toMatchObject({
      error: { code: 'ILLEGAL_TRANSITION' },
    });
    expect(getDb().subOrders.find((candidate) => candidate.id === subOrder.id)?.status).toBe(
      'READY',
    );
  });

  it('assigns an available agent only after all sub-orders are ready', async () => {
    const order = getDb().orders[0];
    const assign = (agentId: string = DEMO_IDS.agent) =>
      fetch(`${API}/orders/${order.id}/assign-agent`, {
        method: 'POST',
        headers: authorizationFor(DEMO_IDS.localAlger),
        body: JSON.stringify({ agent_id: agentId }),
      });

    const earlyResponse = await assign();
    expect(earlyResponse.status).toBe(409);
    expect(await earlyResponse.json()).toMatchObject({
      error: { code: 'STATE_CONFLICT' },
    });

    updateDb((draft) => {
      const targetOrder = draft.orders.find((candidate) => candidate.id === order.id);
      if (!targetOrder) throw new Error('Seed order not found');
      targetOrder.status = 'READY';
      for (const subOrder of draft.subOrders.filter(
        (candidate) => candidate.order_id === order.id,
      )) {
        subOrder.status = 'READY';
      }
    });

    const seedAgent = getDb().users.find((user) => user.id === DEMO_IDS.agent);
    if (!seedAgent?.assigned_warehouse) throw new Error('Seed delivery agent assignment not found');
    const agentFromAnotherWarehouse = {
      ...seedAgent,
      id: 'foreign-warehouse-agent',
      assigned_warehouse: {
        ...seedAgent.assigned_warehouse,
        id: DEMO_IDS.locBlida,
        code: 'LOC-BLI',
        name_fr: 'Entrepôt Blida',
      },
    };
    updateDb((draft) => {
      draft.users.push(agentFromAnotherWarehouse);
    });
    const foreignAgentResponse = await assign(agentFromAnotherWarehouse.id);
    expect(foreignAgentResponse.status).toBe(404);

    const assignedResponse = await assign();
    expect(assignedResponse.status).toBe(200);
    expect(await assignedResponse.json()).toMatchObject({
      id: order.id,
      status: 'READY',
      delivery_agent: { id: DEMO_IDS.agent },
    });
    expect(getDb().orders.find((candidate) => candidate.id === order.id)?.status).toBe('READY');

    updateDb((draft) => {
      const agent = draft.users.find((candidate) => candidate.id === DEMO_IDS.agent);
      if (!agent) throw new Error('Seed delivery agent not found');
      agent.is_available = false;
    });
    const unavailableResponse = await assign();
    expect(unavailableResponse.status).toBe(409);
  });
});
