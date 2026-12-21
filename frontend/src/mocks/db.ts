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

export function getDb(): MockDb {
  if (memoryDb) return memoryDb;
  memoryDb = loadFromStorage() ?? createSeedDb();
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
