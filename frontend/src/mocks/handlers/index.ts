import { isModuleMocked } from '@/lib/env';
import { authHandlers } from '@/mocks/handlers/auth';
import { referenceHandlers } from '@/mocks/handlers/reference';

export function buildMockHandlers() {
  return [
    ...(isModuleMocked('auth') ? authHandlers : []),
    ...(isModuleMocked('reference') ? referenceHandlers : []),
  ];
}
