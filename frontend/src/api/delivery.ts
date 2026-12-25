import { httpRequest } from '@/api/http';
import type { AssignedDelivery, DeliverySummary } from '@/api/types';

export interface ConfirmDeliveryRequest {
  delivery_code: string;
  pod_photo_url?: string | null;
}

export interface FailDeliveryRequest {
  reason: string;
}

export function getAssignedDeliveries(): Promise<AssignedDelivery[]> {
  return httpRequest<AssignedDelivery[]>('/deliveries/assigned', { method: 'GET' });
}

export function getDeliverySummary(): Promise<DeliverySummary> {
  return httpRequest<DeliverySummary>('/deliveries/summary', { method: 'GET' });
}

export function updateDeliveryAvailability(
  isAvailable: boolean,
): Promise<{ is_available: boolean }> {
  return httpRequest<{ is_available: boolean }>('/deliveries/availability', {
    method: 'PATCH',
    body: { is_available: isAvailable },
  });
}

export function startDelivery(orderId: string): Promise<{ order_id: string; status: string }> {
  return httpRequest<{ order_id: string; status: string }>(`/deliveries/${orderId}/start`, {
    method: 'POST',
  });
}

export function confirmDelivery(
  orderId: string,
  body: ConfirmDeliveryRequest,
): Promise<{ order_id: string; status: string }> {
  return httpRequest<{ order_id: string; status: string }>(`/deliveries/${orderId}/confirm`, {
    method: 'POST',
    body,
  });
}

export function failDelivery(
  orderId: string,
  body: FailDeliveryRequest,
): Promise<{ order_id: string; status: string }> {
  return httpRequest<{ order_id: string; status: string }>(`/deliveries/${orderId}/fail`, {
    method: 'POST',
    body,
  });
}
