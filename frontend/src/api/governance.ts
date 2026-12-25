import { httpRequest } from '@/api/http';
import type {
  AdminAnalytics,
  Order,
  OrderRatingResponse,
  SystemSettings,
  Transfer,
  TransferType,
} from '@/api/types';

export interface OverrideTransferRequest {
  transfer_type: TransferType;
  source_warehouse_id: string;
  dest_warehouse_id: string;
  items: Array<{ product_id: string; qty_requested: string }>;
  reason: string;
}

export function getAdminAnalytics(): Promise<AdminAnalytics> {
  return httpRequest<AdminAnalytics>('/admin/analytics', { method: 'GET' });
}

export function getAdminSettings(): Promise<SystemSettings> {
  return httpRequest<SystemSettings>('/admin/settings', { method: 'GET' });
}

export function updateAdminSettings(body: Partial<SystemSettings>): Promise<SystemSettings> {
  return httpRequest<SystemSettings>('/admin/settings', { method: 'PATCH', body });
}

export function forceCancelOrder(orderId: string, reason: string): Promise<Order> {
  return httpRequest<Order>(`/admin/orders/${orderId}/force-cancel`, {
    method: 'POST',
    body: { reason },
  });
}

export function overrideTransfer(body: OverrideTransferRequest): Promise<Transfer> {
  return httpRequest<Transfer>('/admin/transfers/override', {
    method: 'POST',
    body,
  });
}

export function rateOrder(
  orderId: string,
  body: { stars: number; comment: string | null },
): Promise<OrderRatingResponse> {
  return httpRequest<OrderRatingResponse>(`/orders/${orderId}/rating`, {
    method: 'POST',
    body,
  });
}
