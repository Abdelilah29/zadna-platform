import { httpRequest } from '@/api/http';
import type {
  Alert,
  AlertType,
  InventoryRow,
  InventoryStatus,
  PaginatedResponse,
} from '@/api/types';

export interface InventoryParams {
  warehouse_id?: string;
  status?: InventoryStatus;
  page?: number;
  page_size?: number;
}

export interface AdjustInventoryRequest {
  warehouse_id: string;
  product_id: string;
  delta_qty: string;
  reason: string;
}

export interface AlertsParams {
  warehouse_id?: string;
  alert_type?: AlertType;
  is_resolved?: boolean;
  page?: number;
  page_size?: number;
}

export interface ReplenishmentRunReport {
  checked_rows: number;
  low_stock_detected: number;
  transfers_created: number;
  supply_requests_created: number;
}

export function getWarehouseInventory(
  params: InventoryParams = {},
): Promise<PaginatedResponse<InventoryRow>> {
  return httpRequest<PaginatedResponse<InventoryRow>>('/warehouse/inventory', {
    method: 'GET',
    query: {
      warehouse_id: params.warehouse_id,
      status: params.status,
      page: params.page ?? 1,
      page_size: params.page_size ?? 50,
    },
  });
}

export function adjustWarehouseInventory(
  body: AdjustInventoryRequest,
): Promise<InventoryRow> {
  return httpRequest<InventoryRow>('/warehouse/inventory/adjust', {
    method: 'POST',
    body,
  });
}

export function getAlerts(params: AlertsParams = {}): Promise<PaginatedResponse<Alert>> {
  return httpRequest<PaginatedResponse<Alert>>('/alerts', {
    method: 'GET',
    query: {
      warehouse_id: params.warehouse_id,
      alert_type: params.alert_type,
      is_resolved: params.is_resolved,
      page: params.page ?? 1,
      page_size: params.page_size ?? 50,
    },
  });
}

export function runAdminReplenishment(): Promise<ReplenishmentRunReport> {
  return httpRequest<ReplenishmentRunReport>('/admin/replenishment/run', {
    method: 'POST',
  });
}
