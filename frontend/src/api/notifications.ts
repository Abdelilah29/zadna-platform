import { httpRequest } from '@/api/http';
import type { Notification, NotificationsResponse } from '@/api/types';

export function getNotifications(params: {
  unread_only?: boolean;
  page?: number;
  page_size?: number;
} = {}): Promise<NotificationsResponse> {
  return httpRequest<NotificationsResponse>('/notifications', {
    method: 'GET',
    query: {
      unread_only: params.unread_only,
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    },
  });
}

export function markNotificationRead(id: string): Promise<Notification> {
  return httpRequest<Notification>(`/notifications/${id}/read`, { method: 'PATCH' });
}
