import { httpRequest } from '@/api/http';
import type { PaginatedResponse, Product } from '@/api/types';

export interface CatalogQueryParams {
  wilaya: number;
  category?: string;
  q?: string;
  in_season?: boolean;
  antigaspi?: boolean;
  page?: number;
  page_size?: number;
}

export function getCatalog(params: CatalogQueryParams): Promise<PaginatedResponse<Product>> {
  return httpRequest<PaginatedResponse<Product>>('/catalog', {
    method: 'GET',
    skipAuth: true,
    query: {
      wilaya: params.wilaya,
      category: params.category,
      q: params.q,
      in_season: params.in_season ? 'true' : undefined,
      antigaspi: params.antigaspi ? 'true' : undefined,
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    },
  });
}

export function getProductDetail(productId: string, wilaya: number): Promise<Product> {
  return httpRequest<Product>(`/catalog/${productId}`, {
    method: 'GET',
    skipAuth: true,
    query: { wilaya },
  });
}

export function getProductAlternatives(
  productId: string,
  wilaya: number,
): Promise<{ items: Product[] }> {
  return httpRequest<{ items: Product[] }>(`/catalog/${productId}/alternatives`, {
    method: 'GET',
    skipAuth: true,
    query: { wilaya },
  });
}
