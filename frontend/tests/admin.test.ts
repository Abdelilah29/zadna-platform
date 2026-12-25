// @vitest-environment node

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { DEMO_IDS } from '@/mocks/seed';
import { getDb, resetDemoData } from '@/mocks/db';
import { makeMockJwt } from '@/mocks/helpers';
import { adminHandlers } from '@/mocks/handlers/admin';

const server = setupServer(...adminHandlers);
const API = 'http://zadna.test/api/v1';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => resetDemoData());
afterEach(() => {
  server.resetHandlers();
  resetDemoData();
});
afterAll(() => server.close());

function authorizationFor(userId: string, json = true) {
  const user = getDb().users.find((candidate) => candidate.id === userId);
  if (!user) throw new Error(`Seed user ${userId} not found`);
  return {
    Authorization: `Bearer ${makeMockJwt(user)}`,
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  };
}

describe('Admin mock API', () => {
  it('denies non-admin users', async () => {
    const response = await fetch(`${API}/admin/users`, {
      headers: authorizationFor(DEMO_IDS.customer),
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: 'FORBIDDEN' } });
  });

  it('creates staff, updates their details and filters inactive users', async () => {
    const createResponse = await fetch(`${API}/admin/users`, {
      method: 'POST',
      headers: authorizationFor(DEMO_IDS.admin),
      body: JSON.stringify({
        full_name: '  Staff Test  ',
        email: ' STAFF.TEST@DEMO.DZ ',
        phone: ' 0550000100 ',
        password: 'test-password',
        role: 'LOCAL_MGR',
        assigned_warehouse_id: DEMO_IDS.locAlger,
      }),
    });

    expect(createResponse.status).toBe(201);
    const created = await createResponse.json();
    expect(created).toMatchObject({
      full_name: 'Staff Test',
      email: 'staff.test@demo.dz',
      assigned_warehouse: { id: DEMO_IDS.locAlger },
    });
    expect(created.password).toBeUndefined();

    const updateResponse = await fetch(`${API}/admin/users/${created.id}`, {
      method: 'PATCH',
      headers: authorizationFor(DEMO_IDS.admin),
      body: JSON.stringify({
        full_name: 'Updated Staff',
        phone: '0550000200',
        is_active: false,
      }),
    });
    expect(updateResponse.status).toBe(200);

    const filteredResponse = await fetch(
      `${API}/admin/users?role=LOCAL_MGR&is_active=false&q=updated`,
      { headers: authorizationFor(DEMO_IDS.admin) },
    );
    expect(await filteredResponse.json()).toMatchObject({
      total: 1,
      items: [expect.objectContaining({ id: created.id, full_name: 'Updated Staff' })],
    });
  });

  it('rejects an invalid staff role or warehouse assignment', async () => {
    const headers = authorizationFor(DEMO_IDS.admin);
    const body = {
      full_name: 'Invalid Staff',
      email: 'invalid.staff@demo.dz',
      phone: '0550000000',
      password: 'test-password',
      role: 'LOCAL_MGR',
    };

    const customerRoleResponse = await fetch(`${API}/admin/users`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...body, role: 'CUSTOMER' }),
    });
    expect(customerRoleResponse.status).toBe(422);

    const wrongWarehouseResponse = await fetch(`${API}/admin/users`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...body, assigned_warehouse_id: DEMO_IDS.rdcNorth }),
    });
    expect(wrongWarehouseResponse.status).toBe(422);
  });

  it('verifies suppliers and validates product edits without silent success', async () => {
    const supplier = getDb().users.find((user) => user.id === DEMO_IDS.supplier1);
    const product = getDb().products.find((item) => item.supplier?.id === DEMO_IDS.supplier1);
    if (!supplier?.supplier_profile || !product) throw new Error('Seed admin test data missing');

    const verifyResponse = await fetch(`${API}/admin/suppliers/${supplier.id}/verify`, {
      method: 'POST',
      headers: authorizationFor(DEMO_IDS.admin),
      body: JSON.stringify({ is_verified: true }),
    });
    expect(verifyResponse.status).toBe(200);
    expect(
      getDb().users.find((user) => user.id === supplier.id)?.supplier_profile?.is_verified,
    ).toBe(true);
    const unverifyResponse = await fetch(`${API}/admin/suppliers/${supplier.id}/verify`, {
      method: 'POST',
      headers: authorizationFor(DEMO_IDS.admin),
      body: JSON.stringify({ is_verified: false }),
    });
    expect(unverifyResponse.status).toBe(200);
    expect(
      getDb().users.find((user) => user.id === supplier.id)?.supplier_profile?.is_verified,
    ).toBe(false);

    const invalidResponse = await fetch(`${API}/admin/products/${product.id}`, {
      method: 'PATCH',
      headers: authorizationFor(DEMO_IDS.admin),
      body: JSON.stringify({ base_price_dzd: 'not-a-price' }),
    });
    expect(invalidResponse.status).toBe(422);
    expect(getDb().products.find((item) => item.id === product.id)?.base_price_dzd).toBe(
      product.base_price_dzd,
    );

    const editResponse = await fetch(`${API}/admin/products/${product.id}`, {
      method: 'PATCH',
      headers: authorizationFor(DEMO_IDS.admin),
      body: JSON.stringify({
        description_fr: 'Description corrigée',
        description_ar: 'وصف مصحح',
        is_active: false,
      }),
    });
    expect(editResponse.status).toBe(200);
    expect(await editResponse.json()).toMatchObject({
      description_fr: 'Description corrigée',
      description_ar: 'وصف مصحح',
      is_active: false,
    });
    const filteredResponse = await fetch(`${API}/admin/products?is_active=false`, {
      headers: authorizationFor(DEMO_IDS.admin),
    });
    expect((await filteredResponse.json()).items).toContainEqual(
      expect.objectContaining({ id: product.id, is_active: false }),
    );
  });

  it('preserves category parents and prevents self-parenting', async () => {
    const headers = authorizationFor(DEMO_IDS.admin);
    const create = async (slug: string, parent_id: string | null = null) =>
      fetch(`${API}/admin/categories`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          slug,
          name_fr: slug,
          name_ar: `صنف ${slug}`,
          parent_id,
          sort_order: 1,
        }),
      });
    const parentResponse = await create('admin-test-parent');
    const parent = await parentResponse.json();
    const childResponse = await create('admin-test-child', parent.id);
    const child = await childResponse.json();
    expect(child.parent_id).toBe(parent.id);

    const updateResponse = await fetch(`${API}/admin/categories/${child.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ name_fr: 'Enfant corrigé' }),
    });
    expect(await updateResponse.json()).toMatchObject({
      name_fr: 'Enfant corrigé',
      parent_id: parent.id,
    });

    const selfParentResponse = await fetch(`${API}/admin/categories/${child.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ parent_id: child.id }),
    });
    expect(selfParentResponse.status).toBe(422);

    const parentDeleteResponse = await fetch(`${API}/admin/categories/${parent.id}`, {
      method: 'DELETE',
      headers,
    });
    expect(parentDeleteResponse.status).toBe(409);

    const childDeleteResponse = await fetch(`${API}/admin/categories/${child.id}`, {
      method: 'DELETE',
      headers,
    });
    expect(childDeleteResponse.status).toBe(200);
    const parentDeleteAfterChildResponse = await fetch(`${API}/admin/categories/${parent.id}`, {
      method: 'DELETE',
      headers,
    });
    expect(parentDeleteAfterChildResponse.status).toBe(200);
  });

  it('creates warehouses, updates wilaya service and rejects invalid parent RDCs', async () => {
    const headers = authorizationFor(DEMO_IDS.admin);
    const body = {
      code: 'TEST-LOC',
      name_fr: 'Entrepôt test',
      name_ar: 'مستودع تجريبي',
      type: 'LOCAL_WILAYA',
      region: 'NORTH',
      wilaya_code: 16,
      parent_rdc_id: DEMO_IDS.rdcNorth,
      address: 'Alger',
      latitude: '36.75',
      longitude: '3.05',
    };
    const createResponse = await fetch(`${API}/admin/warehouses`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    expect(createResponse.status).toBe(201);
    const created = await createResponse.json();
    expect(created).toMatchObject({ code: 'TEST-LOC', parent_rdc_id: DEMO_IDS.rdcNorth });

    const updateResponse = await fetch(`${API}/admin/warehouses/${created.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ is_active: false }),
    });
    expect(updateResponse.status).toBe(200);
    expect(getDb().warehouses.find((warehouse) => warehouse.id === created.id)?.is_active).toBe(
      false,
    );

    const wilaya = getDb().wilayas[0];
    const nextServed = !wilaya.is_served;
    const wilayaResponse = await fetch(`${API}/admin/wilayas/${wilaya.code}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ is_served: nextServed }),
    });
    expect(await wilayaResponse.json()).toMatchObject({ is_served: nextServed });

    const invalidParentResponse = await fetch(`${API}/admin/warehouses`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...body, code: 'TEST-BAD', parent_rdc_id: DEMO_IDS.locAlger }),
    });
    expect(invalidParentResponse.status).toBe(422);
  });

  it('imports quoted CSV fields and reports malformed rows with source line numbers', async () => {
    const formData = new FormData();
    formData.append(
      'file',
      new File(
        [
          '\uFEFFname,type,months_mask\r\n"Pomme, granny",FRUIT,4095\r\nBad,UNKNOWN,4\r\nIncomplete,FRUIT\r\n',
        ],
        'seasonal.csv',
        { type: 'text/csv' },
      ),
    );

    const response = await fetch(`${API}/admin/seasonal-produce/import`, {
      method: 'POST',
      headers: authorizationFor(DEMO_IDS.admin, false),
      body: formData,
    });
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toMatchObject({
      rows_read: 3,
      inserted: 1,
      rejected: 2,
      rejected_rows: [expect.objectContaining({ line: 3 }), expect.objectContaining({ line: 4 })],
    });
    expect(getDb().seasonalProduce.some((item) => item.name_display === 'Pomme, granny')).toBe(
      true,
    );
  });
});
