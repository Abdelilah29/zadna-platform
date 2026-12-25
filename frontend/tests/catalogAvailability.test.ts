import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import type { Product } from '@/api/types';
import { catalogHandlers } from '@/mocks/handlers/catalog';
import { getDb, resetDemoData } from '@/mocks/db';

const server = setupServer(...catalogHandlers);
const API_BASE = 'http://zadna.test/api/v1';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(() => resetDemoData());
afterEach(() => {
  server.resetHandlers();
  resetDemoData();
});
afterAll(() => server.close());

describe('Catalog availability across served wilayas', () => {
  it('has local stock and regional replenishment for every served wilaya', async () => {
    const servedWilayas = getDb().wilayas.filter((wilaya) => wilaya.is_served);

    expect(servedWilayas).toHaveLength(7);

    for (const wilaya of servedWilayas) {
      const response = await fetch(`${API_BASE}/catalog?wilaya=${wilaya.code}&page_size=100`);
      expect(response.status).toBe(200);

      const { items } = (await response.json()) as { items: Product[] };
      const tomatoes = items.find((product) => product.sku === 'TOM-001');
      const jben = items.find((product) => product.sku === 'JBN-001');

      expect(tomatoes?.availability).toBe('IN_STOCK');
      expect(Number(tomatoes?.available_qty)).toBeGreaterThan(0);
      expect(jben?.availability).toBe('COMING_SOON');
      expect(Number(jben?.available_qty)).toBe(0);
    }
  });
});
