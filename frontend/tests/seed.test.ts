import { describe, expect, it } from 'vitest';
import { createSeedDb } from '@/mocks/seed';
import { getHomePathForRole } from '@/features/auth/authStore';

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

  it('provides a local photo asset for every seeded product', () => {
    const { products } = createSeedDb();

    expect(
      products.every(
        (product) => product.image_url === `/products/${product.sku.toLowerCase()}.jpg`,
      ),
    ).toBe(true);
  });
});
