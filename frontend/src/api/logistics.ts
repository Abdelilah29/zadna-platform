import { httpRequest } from '@/api/http';
import type {
  PaginatedResponse,
  SupplyRequest,
  SupplyStatus,
  Transfer,
  TransferStatus,
} from '@/api/types';

export interface ReceiveSupplyRequest {
  qty_received: string;
  quality_approved: boolean;
  qa_note: string | null;
  quality_photo_url: string | null;
}

export interface CreateTransferRequest {
  source_warehouse_id: string;
  dest_warehouse_id: string;
  items: Array<{ product_id: string; qty_requested: string }>;
}

export interface CreateSupplyRequestInput {
  product_id: string;
  dest_warehouse_id: string;
  qty_requested: string;
  harvested_at: string | null;
  delivery_info: { date: string; vehicle: string } | null;
}

export interface DispatchSupplyRequestInput {
  delivery_info: { date: string; vehicle: string };
}

export function getSupplierSupplyRequests(params: {
  status?: SupplyStatus;
  page?: number;
  page_size?: number;
} = {}): Promise<PaginatedResponse<SupplyRequest>> {
  return httpRequest<PaginatedResponse<SupplyRequest>>('/suppliers/supply-requests', {
    method: 'GET',
    query: {
      status: params.status,
      page: params.page ?? 1,
      page_size: params.page_size ?? 50,
    },
  });
}

export function createSupplierSupplyRequest(
  body: CreateSupplyRequestInput,
): Promise<SupplyRequest> {
  return httpRequest<SupplyRequest>('/suppliers/supply-requests', {
    method: 'POST',
    body,
  });
}

export function dispatchSupplierSupplyRequest(
  id: string,
  body: DispatchSupplyRequestInput,
): Promise<SupplyRequest> {
  return httpRequest<SupplyRequest>(`/suppliers/supply-requests/${id}/dispatch`, {
    method: 'POST',
    body,
  });
}

export function getRdcSupplies(params: {
  status?: SupplyStatus;
  page?: number;
  page_size?: number;
} = {}): Promise<PaginatedResponse<SupplyRequest>> {
  return httpRequest<PaginatedResponse<SupplyRequest>>('/rdc/supplies', {
    method: 'GET',
    query: {
      status: params.status,
      page: params.page ?? 1,
      page_size: params.page_size ?? 50,
    },
  });
}

export function approveRdcSupply(id: string): Promise<SupplyRequest> {
  return httpRequest<SupplyRequest>(`/rdc/supplies/${id}/approve`, { method: 'POST' });
}

export function rejectRdcSupply(id: string, reason: string): Promise<SupplyRequest> {
  return httpRequest<SupplyRequest>(`/rdc/supplies/${id}/reject`, {
    method: 'POST',
    body: { reason },
  });
}

export function receiveRdcSupply(id: string, body: ReceiveSupplyRequest): Promise<SupplyRequest> {
  return httpRequest<SupplyRequest>(`/rdc/supplies/${id}/receive`, {
    method: 'POST',
    body,
  });
}

export function getTransfers(params: {
  status?: TransferStatus;
  page?: number;
  page_size?: number;
} = {}): Promise<PaginatedResponse<Transfer>> {
  return httpRequest<PaginatedResponse<Transfer>>('/transfers', {
    method: 'GET',
    query: {
      status: params.status,
      page: params.page ?? 1,
      page_size: params.page_size ?? 50,
    },
  });
}

export function createTransfer(body: CreateTransferRequest): Promise<Transfer> {
  return httpRequest<Transfer>('/transfers', { method: 'POST', body });
}

export function approveTransfer(id: string): Promise<Transfer> {
  return httpRequest<Transfer>(`/transfers/${id}/approve`, { method: 'PATCH' });
}

export function rejectTransfer(id: string, reason: string): Promise<Transfer> {
  return httpRequest<Transfer>(`/transfers/${id}/reject`, {
    method: 'PATCH',
    body: { reason },
  });
}

export function dispatchTransfer(
  id: string,
  body: { items: Array<{ product_id: string; qty_shipped: string }>; estimated_arrival_at: string | null },
): Promise<Transfer> {
  return httpRequest<Transfer>(`/transfers/${id}/dispatch`, {
    method: 'PATCH',
    body,
  });
}

export function receiveTransfer(
  id: string,
  body: { items: Array<{ product_id: string; qty_received: string }> },
): Promise<Transfer> {
  return httpRequest<Transfer>(`/transfers/${id}/receive`, {
    method: 'PATCH',
    body,
  });
}

export function cancelTransfer(id: string): Promise<Transfer> {
  return httpRequest<Transfer>(`/transfers/${id}/cancel`, { method: 'PATCH' });
}
