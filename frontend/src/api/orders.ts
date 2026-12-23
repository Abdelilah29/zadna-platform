import { httpRequest } from '@/api/http';
import type {
  CreateOrderRequest,
  CreateOrderResponse,
  Order,
  PaginatedResponse,
  SubOrderTransitionRequest,
  SubOrderTransitionResponse,
} from '@/api/types';

export interface MyOrdersParams {
  status?: string;
  page?: number;
  page_size?: number;
}

export function createOrder(
  body: CreateOrderRequest,
  idempotencyKey: string,
): Promise<CreateOrderResponse> {
  return httpRequest<CreateOrderResponse>('/orders', {
    method: 'POST',
    body,
    headers: { 'Idempotency-Key': idempotencyKey },
  });
}

export function getMyOrders(params: MyOrdersParams = {}): Promise<PaginatedResponse<Order>> {
  return httpRequest<PaginatedResponse<Order>>('/orders/my', {
    method: 'GET',
    query: {
      status: params.status,
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    },
  });
}

export function getOrder(orderId: string): Promise<Order> {
  return httpRequest<Order>(`/orders/${orderId}`, { method: 'GET' });
}

export function transitionSubOrder(
  subOrderId: string,
  body: SubOrderTransitionRequest,
): Promise<SubOrderTransitionResponse> {
  return httpRequest<SubOrderTransitionResponse>(`/sub-orders/${subOrderId}/transitions`, {
    method: 'POST',
    body,
  });
}
