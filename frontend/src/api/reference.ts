import { httpRequest } from '@/api/http';
import type { Category, Wilaya } from '@/api/types';

export function getWilayas(): Promise<Wilaya[]> {
  return httpRequest<Wilaya[]>('/wilayas', {
    method: 'GET',
    skipAuth: true,
  });
}

export function getCategories(): Promise<Category[]> {
  return httpRequest<Category[]>('/categories', {
    method: 'GET',
    skipAuth: true,
  });
}
