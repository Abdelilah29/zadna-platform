import i18n from '@/i18n';

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'NOT_AUTHENTICATED'
  | 'TOKEN_EXPIRED'
  | 'INVALID_CREDENTIALS'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'WILAYA_NOT_SERVED'
  | 'INSUFFICIENT_STOCK'
  | 'ILLEGAL_TRANSITION'
  | 'CART_EMPTY'
  | 'CART_WILAYA_MISMATCH'
  | 'DUPLICATE'
  | 'STATE_CONFLICT'
  | 'VALIDATION_ERROR'
  | 'INVALID_QUANTITY'
  | 'INVALID_DELIVERY_CODE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'
  | 'NETWORK_ERROR';

export interface ApiErrorEnvelope {
  error: {
    code: ApiErrorCode;
    message: string;
    details: unknown;
  };
}

export interface InsufficientStockDetail {
  product_id: string;
  requested: string;
  available: string;
}

export interface RateLimitedDetail {
  retry_after_seconds: number;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details: unknown;
  readonly requestId: string | null;

  constructor(params: {
    status: number;
    code: ApiErrorCode;
    message: string;
    details?: unknown;
    requestId?: string | null;
  }) {
    super(params.message);
    this.name = 'ApiClientError';
    this.status = params.status;
    this.code = params.code;
    this.details = params.details ?? null;
    this.requestId = params.requestId ?? null;
  }
}

export function isApiClientError(err: unknown): err is ApiClientError {
  return err instanceof ApiClientError;
}

/**
 * Translates any API error by its `code` (never by server `message`).
 */
export function translateApiError(err: unknown): string {
  if (err instanceof ApiClientError) {
    if (
      err.code === 'RATE_LIMITED' &&
      err.details &&
      typeof err.details === 'object' &&
      'retry_after_seconds' in err.details
    ) {
      const seconds = Number((err.details as RateLimitedDetail).retry_after_seconds) || 60;
      return i18n.t('errors.RATE_LIMITED', { seconds });
    }
    const key = `errors.${err.code}`;
    const translated = i18n.t(key);
    return translated !== key ? translated : i18n.t('errors.INTERNAL_ERROR');
  }
  return i18n.t('errors.NETWORK_ERROR');
}

export function isAuthSessionInvalidError(err: unknown): boolean {
  return (
    err instanceof ApiClientError &&
    err.status === 401 &&
    (err.code === 'NOT_AUTHENTICATED' || err.code === 'TOKEN_EXPIRED')
  );
}
