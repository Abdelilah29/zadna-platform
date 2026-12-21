import { env } from '@/lib/env';
import {
  ApiClientError,
  isAuthSessionInvalidError,
  type ApiErrorCode,
  type ApiErrorEnvelope,
} from '@/api/errors';
import { useAuthStore } from '@/features/auth/authStore';

export interface HttpRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  skipAuth?: boolean;
  /** Set true for root endpoints like GET /health outside /api/v1 */
  rootPath?: boolean;
}

let onUnauthorizedRedirect: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: () => void): void {
  onUnauthorizedRedirect = handler;
}

function buildUrl(
  path: string,
  rootPath: boolean | undefined,
  query?: HttpRequestOptions['query'],
): string {
  const base = rootPath ? env.apiUrl : env.apiBaseUrl;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${base}${normalizedPath}`);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

export async function httpRequest<T>(path: string, options: HttpRequestOptions = {}): Promise<T> {
  const {
    body,
    query,
    skipAuth = false,
    rootPath = false,
    headers: customHeaders,
    ...init
  } = options;

  const headers = new Headers(customHeaders);
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  if (!isFormData && body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!skipAuth) {
    const token = useAuthStore.getState().token;
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, rootPath, query), {
      ...init,
      headers,
      body: body === undefined ? undefined : isFormData ? (body as FormData) : JSON.stringify(body),
    });
  } catch (networkErr) {
    throw new ApiClientError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: networkErr instanceof Error ? networkErr.message : 'Network error',
      details: null,
      requestId: null,
    });
  }

  const requestId = response.headers.get('X-Request-ID');

  if (response.status === 204) {
    return undefined as T;
  }

  let payload: unknown = null;
  const contentType = response.headers.get('Content-Type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const errShape = payload as Partial<ApiErrorEnvelope> | null;
    const code: ApiErrorCode = errShape?.error?.code ?? 'INTERNAL_ERROR';
    const message = errShape?.error?.message ?? `HTTP ${response.status}`;
    const details = errShape?.error?.details ?? null;

    const apiError = new ApiClientError({
      status: response.status,
      code,
      message,
      details,
      requestId,
    });

    if (isAuthSessionInvalidError(apiError)) {
      useAuthStore.getState().clearSession();
      onUnauthorizedRedirect?.();
    }

    throw apiError;
  }

  return payload as T;
}
