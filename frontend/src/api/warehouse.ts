import { httpRequest } from '@/api/http';
import type {
  Order,
  OrderStatus,
  PaginatedResponse,
  WarehouseAgent,
  WarehouseOrder,
} from '@/api/types';

export interface WarehouseOrdersParams {
  status?: OrderStatus;
  page?: number;
  page_size?: number;
}

export function getWarehouseOrders(
  params: WarehouseOrdersParams = {},
): Promise<PaginatedResponse<WarehouseOrder>> {
  return httpRequest<PaginatedResponse<WarehouseOrder>>('/warehouse/orders', {
    method: 'GET',
    query: {
      status: params.status,
      page: params.page ?? 1,
      page_size: params.page_size ?? 50,
    },
  });
}

export function getWarehouseAgents(): Promise<WarehouseAgent[]> {
  return httpRequest<WarehouseAgent[]>('/warehouse/agents', { method: 'GET' });
}

export function assignOrderAgent(orderId: string, agentId: string): Promise<Order> {
  return httpRequest<Order>(`/orders/${orderId}/assign-agent`, {
    method: 'POST',
    body: { agent_id: agentId },
  });
}
