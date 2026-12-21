import { http } from 'msw';
import { getDb } from '@/mocks/db';
import { jsonOk } from '@/mocks/helpers';

export const referenceHandlers = [
  http.get('*/api/v1/wilayas', () => {
    const db = getDb();
    return jsonOk(db.wilayas);
  }),

  http.get('*/api/v1/categories', () => {
    const db = getDb();
    const sorted = [...db.categories].sort((a, b) => a.sort_order - b.sort_order);
    return jsonOk(sorted);
  }),
];
