import { describe, expect, it } from 'vitest';
import { createSeedDb } from '@/mocks/seed';
import {
  getCustomerNavigationMode,
  getHomePathForRole,
  MOBILE_APP_DEMO_EMAIL,
} from '@/features/auth/authStore';

describe('Mock seed and role routing', () => {
  it('seeds 58 wilayas, 4 RDCs, 24 products, and 9 demo accounts', () => {
    const db = createSeedDb();
    expect(db.wilayas).toHaveLength(58);
    expect(db.warehouses.filter((w) => w.type === 'REGIONAL_DC')).toHaveLength(4);
    expect(db.products.length).toBeGreaterThanOrEqual(24);
    expect(db.users).toHaveLength(9);
    expect(db.orders[0].sub_orders).toHaveLength(2);
    expect(db.users.filter((user) => user.role === 'CUSTOMER').map((user) => user.email)).toEqual([
      'customer@demo.dz',
      'client.mobile@demo.dz',
    ]);
  });

  it('maps each role to its dedicated route prefix', () => {
    expect(getHomePathForRole('CUSTOMER')).toBe('/');
    expect(getHomePathForRole('SUPPLIER')).toBe('/supplier');
    expect(getHomePathForRole('LOCAL_MGR')).toBe('/warehouse');
    expect(getHomePathForRole('REGIONAL_MGR')).toBe('/rdc');
    expect(getHomePathForRole('DELIVERY_AGENT')).toBe('/delivery');
    expect(getHomePathForRole('ADMIN')).toBe('/admin');
  });

  it('assigns separate navigation modes to the mobile-app and web demo customers', () => {
    const customers = createSeedDb().users.filter((user) => user.role === 'CUSTOMER');
    const mobileCustomer = customers.find((user) => user.email === MOBILE_APP_DEMO_EMAIL);
    const webCustomer = customers.find((user) => user.email === 'customer@demo.dz');

    expect(getCustomerNavigationMode(mobileCustomer ?? null)).toBe('mobile-app');
    expect(getCustomerNavigationMode(webCustomer ?? null)).toBe('web');
  });

  it('provides a local photo asset for every seeded product', () => {
    const { products } = createSeedDb();

    expect(
      products.every(
        (product) => product.image_url === `/products/${product.sku.toLowerCase()}.jpg`,
      ),
    ).toBe(true);
  });
});
