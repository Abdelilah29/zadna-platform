import { httpRequest } from '@/api/http';
import type {
  Category,
  PaginatedResponse,
  Region,
  SeasonalImportReport,
  SupplierProduct,
  User,
  UserRole,
  Warehouse,
  WarehouseType,
  Wilaya,
} from '@/api/types';

export interface AdminUsersParams {
  role?: UserRole;
  is_active?: boolean;
  q?: string;
  page?: number;
  page_size?: number;
}

export interface CreateAdminUserRequest {
  full_name: string;
  email: string;
  phone: string;
  password: string;
  role: Extract<UserRole, 'LOCAL_MGR' | 'REGIONAL_MGR' | 'DELIVERY_AGENT' | 'ADMIN'>;
  assigned_warehouse_id: string | null;
}

export interface UpdateAdminUserRequest {
  full_name?: string;
  phone?: string;
  is_active?: boolean;
  assigned_warehouse_id?: string | null;
}

export interface AdminProductsParams {
  q?: string;
  is_active?: boolean;
  page?: number;
  page_size?: number;
}

export interface UpdateAdminProductRequest {
  name_fr?: string;
  name_ar?: string;
  description_fr?: string;
  description_ar?: string;
  base_price_dzd?: string;
  is_active?: boolean;
}

export interface CreateCategoryRequest {
  slug: string;
  name_fr: string;
  name_ar: string;
  parent_id: string | null;
  sort_order: number;
}

export interface UpdateCategoryRequest {
  slug?: string;
  name_fr?: string;
  name_ar?: string;
  parent_id?: string | null;
  sort_order?: number;
}

export interface CreateWarehouseRequest {
  code: string;
  name_fr: string;
  name_ar: string;
  type: WarehouseType;
  region: Region;
  wilaya_code: number | null;
  parent_rdc_id: string | null;
  address: string;
  latitude: string;
  longitude: string;
}

export type UpdateWarehouseRequest = Partial<CreateWarehouseRequest> & {
  is_active?: boolean;
};

export function getAdminUsers(params: AdminUsersParams = {}): Promise<PaginatedResponse<User>> {
  return httpRequest<PaginatedResponse<User>>('/admin/users', {
    method: 'GET',
    query: {
      role: params.role,
      is_active: params.is_active,
      q: params.q?.trim() || undefined,
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    },
  });
}

export function createAdminUser(body: CreateAdminUserRequest): Promise<User> {
  return httpRequest<User>('/admin/users', { method: 'POST', body });
}

export function updateAdminUser(id: string, body: UpdateAdminUserRequest): Promise<User> {
  return httpRequest<User>(`/admin/users/${id}`, { method: 'PATCH', body });
}

export function verifySupplier(supplierId: string, isVerified: boolean): Promise<User> {
  return httpRequest<User>(`/admin/suppliers/${supplierId}/verify`, {
    method: 'POST',
    body: { is_verified: isVerified },
  });
}

export function getAdminProducts(
  params: AdminProductsParams = {},
): Promise<PaginatedResponse<SupplierProduct>> {
  return httpRequest<PaginatedResponse<SupplierProduct>>('/admin/products', {
    method: 'GET',
    query: {
      q: params.q?.trim() || undefined,
      is_active: params.is_active,
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    },
  });
}

export function updateAdminProduct(
  id: string,
  body: UpdateAdminProductRequest,
): Promise<SupplierProduct> {
  return httpRequest<SupplierProduct>(`/admin/products/${id}`, { method: 'PATCH', body });
}

export function getAdminCategories(): Promise<Category[]> {
  return httpRequest<Category[]>('/admin/categories', { method: 'GET' });
}

export function createAdminCategory(body: CreateCategoryRequest): Promise<Category> {
  return httpRequest<Category>('/admin/categories', { method: 'POST', body });
}

export function updateAdminCategory(id: string, body: UpdateCategoryRequest): Promise<Category> {
  return httpRequest<Category>(`/admin/categories/${id}`, { method: 'PATCH', body });
}

export function deleteAdminCategory(id: string): Promise<{ deleted: boolean }> {
  return httpRequest<{ deleted: boolean }>(`/admin/categories/${id}`, { method: 'DELETE' });
}

export function getAdminWilayas(): Promise<Wilaya[]> {
  return httpRequest<Wilaya[]>('/admin/wilayas', { method: 'GET' });
}

export function updateAdminWilaya(
  code: number,
  body: { is_served: boolean },
): Promise<Wilaya> {
  return httpRequest<Wilaya>(`/admin/wilayas/${code}`, { method: 'PATCH', body });
}

export function getAdminWarehouses(): Promise<Warehouse[]> {
  return httpRequest<Warehouse[]>('/admin/warehouses', { method: 'GET' });
}

export function createAdminWarehouse(body: CreateWarehouseRequest): Promise<Warehouse> {
  return httpRequest<Warehouse>('/admin/warehouses', { method: 'POST', body });
}

export function updateAdminWarehouse(
  id: string,
  body: UpdateWarehouseRequest,
): Promise<Warehouse> {
  return httpRequest<Warehouse>(`/admin/warehouses/${id}`, { method: 'PATCH', body });
}

export function importSeasonalProduceCsv(file: File): Promise<SeasonalImportReport> {
  const formData = new FormData();
  formData.append('file', file);
  return httpRequest<SeasonalImportReport>('/admin/seasonal-produce/import', {
    method: 'POST',
    body: formData,
  });
}
