import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSeedDb, DEMO_IDS } from '@/mocks/seed';

const storedValues = new Map<string, string>();
const browserStorage = {
  getItem: (key: string) => storedValues.get(key) ?? null,
  setItem: (key: string, value: string) => storedValues.set(key, value),
};

beforeEach(() => {
  storedValues.clear();
  Object.defineProperty(window, 'localStorage', { configurable: true, value: browserStorage });
});

afterEach(() => {
  storedValues.clear();
  vi.resetModules();
});

describe('Persisted demo database migration', () => {
  it('backfills missing regional inventory without overwriting existing stock', async () => {
    const legacyDb = createSeedDb();
    const algerTomatoes = legacyDb.inventories.find(
      (row) => row.warehouse_id === DEMO_IDS.locAlger && row.product.sku === 'TOM-001',
    );
    if (!algerTomatoes) throw new Error('Seed tomato inventory not found');
    algerTomatoes.available_qty = '7.000';
    legacyDb.inventories = legacyDb.inventories.filter(
      (row) => row.warehouse_id === DEMO_IDS.locAlger || row.warehouse_id === DEMO_IDS.rdcNorth,
    );
    storedValues.set('zadna.mock.db.v1', JSON.stringify(legacyDb));
    vi.resetModules();

    const { getDb } = await import('@/mocks/db');
    const migratedDb = getDb();
    const preservedAlgerStock = migratedDb.inventories.find(
      (row) => row.warehouse_id === DEMO_IDS.locAlger && row.product.sku === 'TOM-001',
    );
    const addedBejaiaStock = migratedDb.inventories.find(
      (row) => row.warehouse_id === DEMO_IDS.locBejaia && row.product.sku === 'TOM-001',
    );

    expect(preservedAlgerStock?.available_qty).toBe('7.000');
    expect(Number(addedBejaiaStock?.available_qty)).toBeGreaterThan(0);
  });
});
