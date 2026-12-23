import { httpRequest } from '@/api/http';
import type { Cart, PutCartItemRequest } from '@/api/types';

export function getCart(): Promise<Cart> {
  return httpRequest<Cart>('/cart', { method: 'GET' });
}

export function putCartItem(body: PutCartItemRequest): Promise<Cart> {
  return httpRequest<Cart>('/cart/items', { method: 'PUT', body });
}

export function deleteCartItem(productId: string): Promise<Cart> {
  return httpRequest<Cart>(`/cart/items/${productId}`, { method: 'DELETE' });
}

export function clearCart(): Promise<void> {
  return httpRequest<void>('/cart', { method: 'DELETE' });
}
