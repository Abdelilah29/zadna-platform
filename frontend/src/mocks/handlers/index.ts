import { isModuleMocked } from '@/lib/env';
import { authHandlers } from '@/mocks/handlers/auth';
import { catalogHandlers } from '@/mocks/handlers/catalog';
import { referenceHandlers } from '@/mocks/handlers/reference';

export function buildMockHandlers() {
  return [
    ...(isModuleMocked('auth') ? authHandlers : []),
    ...(isModuleMocked('reference') ? referenceHandlers : []),
    ...(isModuleMocked('catalog') ? catalogHandlers : []),
  ];
}
