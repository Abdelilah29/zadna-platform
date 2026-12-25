import { httpRequest } from '@/api/http';
import type { Address, CreateAddressRequest } from '@/api/types';

export function getAddresses(): Promise<Address[]> {
  return httpRequest<Address[]>('/addresses', { method: 'GET' });
}

export function createAddress(body: CreateAddressRequest): Promise<Address> {
  return httpRequest<Address>('/addresses', { method: 'POST', body });
}
