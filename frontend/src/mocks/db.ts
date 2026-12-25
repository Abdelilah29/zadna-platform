import { createSeedDb, type MockDb } from '@/mocks/seed';

const STORAGE_KEY = 'zadna.mock.db.v1';

let memoryDb: MockDb | null = null;

function loadFromStorage(): MockDb | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MockDb;
  } catch {
    return null;
  }
}

function backfillSeedInventory(db: MockDb): void {
  const seededInventory = createSeedDb().inventories;
  const existing = new Set(db.inventories.map((row) => `${row.warehouse_id}:${row.product_id}`));
  const warehouseIds = new Set(db.warehouses.map((warehouse) => warehouse.id));
  const productIds = new Set(db.products.map((product) => product.id));
  const missingRows = seededInventory.filter(
    (row) =>
      warehouseIds.has(row.warehouse_id) &&
      productIds.has(row.product_id) &&
      !existing.has(`${row.warehouse_id}:${row.product_id}`),
  );

  db.inventories.push(...missingRows);
}

export function getDb(): MockDb {
  if (memoryDb) return memoryDb;
  const storedDb = loadFromStorage();
  memoryDb = storedDb ?? createSeedDb();
  if (storedDb) backfillSeedInventory(memoryDb);
  persistDb(memoryDb);
  return memoryDb;
}

export function persistDb(db: MockDb): void {
  memoryDb = db;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore quota errors in constrained environments
  }
}

export function updateDb(mutator: (db: MockDb) => void): MockDb {
  const db = getDb();
  mutator(db);
  persistDb(db);
  return db;
}

export function resetDemoData(): MockDb {
  const fresh = createSeedDb();
  persistDb(fresh);
  return fresh;
}
