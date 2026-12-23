import { httpRequest } from '@/api/http';
import type { Address } from '@/api/types';

export function getAddresses(): Promise<Address[]> {
  return httpRequest<Address[]>('/addresses', { method: 'GET' });
}
