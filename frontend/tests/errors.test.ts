import { describe, expect, it } from 'vitest';
import '@/i18n';
import i18n from '@/i18n';
import { ApiClientError, isAuthSessionInvalidError, translateApiError } from '@/api/errors';

describe('API error handling', () => {
  it('translates errors by code in FR and AR', async () => {
    await i18n.changeLanguage('fr');
    const err = new ApiClientError({
      status: 409,
      code: 'INSUFFICIENT_STOCK',
      message: 'Raw server message',
      requestId: 'req-1234',
    });
    expect(translateApiError(err)).toBe('Stock insuffisant pour un ou plusieurs produits.');

    await i18n.changeLanguage('ar');
    expect(translateApiError(err)).toBe('المخزون غير كافٍ لمنتج أو أكثر.');
    await i18n.changeLanguage('fr');
  });

  it('includes retry_after_seconds for RATE_LIMITED', async () => {
    await i18n.changeLanguage('fr');
    const err = new ApiClientError({
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Too many requests',
      details: { retry_after_seconds: 42 },
    });
    expect(translateApiError(err)).toContain('42');
  });

  it('only treats NOT_AUTHENTICATED and TOKEN_EXPIRED 401 as session invalid', () => {
    const expired = new ApiClientError({
      status: 401,
      code: 'TOKEN_EXPIRED',
      message: 'Expired',
    });
    const badCreds = new ApiClientError({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'Wrong password',
    });
    expect(isAuthSessionInvalidError(expired)).toBe(true);
    expect(isAuthSessionInvalidError(badCreds)).toBe(false);
  });
});
