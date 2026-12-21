import { httpRequest } from '@/api/http';
import type { AuthResponse, LoginRequest, RegisterRequest, User } from '@/api/types';

export function login(body: LoginRequest): Promise<AuthResponse> {
  return httpRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body,
    skipAuth: true,
  });
}

export function register(body: RegisterRequest): Promise<AuthResponse> {
  return httpRequest<AuthResponse>('/auth/register', {
    method: 'POST',
    body,
    skipAuth: true,
  });
}

export function getMe(): Promise<User> {
  return httpRequest<User>('/auth/me', {
    method: 'GET',
  });
}
