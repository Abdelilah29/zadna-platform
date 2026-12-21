import { HttpResponse } from 'msw';
import type { ApiErrorCode } from '@/api/errors';
import type { User } from '@/api/types';
import { getDb } from '@/mocks/db';
import type { MockUserRecord } from '@/mocks/seed';

export function makeRequestId(): string {
  return `req-${crypto.randomUUID().slice(0, 8)}`;
}

export function jsonOk<T>(data: T, status = 200): HttpResponse<never> {
  return HttpResponse.json(data as never, {
    status,
    headers: { 'X-Request-ID': makeRequestId() },
  });
}

export function jsonError(
  status: number,
  code: ApiErrorCode,
  message: string,
  details: unknown = null,
): HttpResponse<never> {
  return HttpResponse.json(
    {
      error: {
        code,
        message,
        details,
      },
    } as never,
    {
      status,
      headers: { 'X-Request-ID': makeRequestId() },
    },
  );
}

export function toPublicUser(record: MockUserRecord): User {
  const { password: _password, ...user } = record;
  return user;
}

export function makeMockJwt(user: MockUserRecord): string {
  const payload = {
    sub: user.id,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + 7200,
  };
  const encoded = btoa(JSON.stringify(payload));
  return `mock.${encoded}.sig`;
}

export function getAuthenticatedUser(
  request: Request,
): { user: MockUserRecord; error?: undefined } | { user?: undefined; error: HttpResponse<never> } {
  const auth = request.headers.get('Authorization');
  if (!auth || !auth.startsWith('Bearer ')) {
    return { error: jsonError(401, 'NOT_AUTHENTICATED', 'Missing bearer token') };
  }
  const token = auth.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'mock') {
    return { error: jsonError(401, 'NOT_AUTHENTICATED', 'Malformed token') };
  }

  try {
    const decoded = JSON.parse(atob(parts[1])) as { sub?: string; exp?: number };
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return { error: jsonError(401, 'TOKEN_EXPIRED', 'Token expired') };
    }
    const db = getDb();
    const user = db.users.find((u) => u.id === decoded.sub);
    if (!user || !user.is_active) {
      return { error: jsonError(401, 'NOT_AUTHENTICATED', 'User not found or inactive') };
    }
    return { user };
  } catch {
    return { error: jsonError(401, 'NOT_AUTHENTICATED', 'Invalid token payload') };
  }
}
