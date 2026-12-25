import { httpRequest } from '@/api/http';
import type {
  PaginatedResponse,
  SubOrderStatus,
  SupplierDashboard,
  SupplierProduct,
  SupplierSubOrderItem,
  UnitType,
} from '@/api/types';

export interface SupplierProductsParams {
  q?: string;
  is_active?: boolean;
  page?: number;
  page_size?: number;
}

export interface SupplierSubOrdersParams {
  status?: SubOrderStatus;
  page?: number;
  page_size?: number;
}

export interface CreateSupplierProductRequest {
  sku: string;
  name_fr: string;
  name_ar: string;
  description_fr: string;
  description_ar: string;
  category_id: string;
  unit_type: UnitType;
  base_price_dzd: string;
  qty_step: string;
  min_order_qty: string;
  is_fresh: boolean;
  antigaspi_stock_threshold: string;
  image_url: string | null;
}

export type UpdateSupplierProductRequest = Partial<CreateSupplierProductRequest> & {
  is_active?: boolean;
};

export function getSupplierDashboard(): Promise<SupplierDashboard> {
  return httpRequest<SupplierDashboard>('/suppliers/dashboard', { method: 'GET' });
}

export function getSupplierProducts(
  params: SupplierProductsParams = {},
): Promise<PaginatedResponse<SupplierProduct>> {
  return httpRequest<PaginatedResponse<SupplierProduct>>('/suppliers/products', {
    method: 'GET',
    query: {
      q: params.q?.trim() || undefined,
      is_active: params.is_active,
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    },
  });
}

export function createSupplierProduct(
  body: CreateSupplierProductRequest,
): Promise<SupplierProduct> {
  return httpRequest<SupplierProduct>('/suppliers/products', {
    method: 'POST',
    body,
  });
}

export function updateSupplierProduct(
  id: string,
  body: UpdateSupplierProductRequest,
): Promise<SupplierProduct> {
  return httpRequest<SupplierProduct>(`/suppliers/products/${id}`, {
    method: 'PATCH',
    body,
  });
}

export function deleteSupplierProduct(id: string): Promise<SupplierProduct> {
  return httpRequest<SupplierProduct>(`/suppliers/products/${id}`, {
    method: 'DELETE',
  });
}

export function getSupplierSubOrders(
  params: SupplierSubOrdersParams = {},
): Promise<PaginatedResponse<SupplierSubOrderItem>> {
  return httpRequest<PaginatedResponse<SupplierSubOrderItem>>('/suppliers/sub-orders', {
    method: 'GET',
    query: {
      status: params.status,
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    },
  });
}
