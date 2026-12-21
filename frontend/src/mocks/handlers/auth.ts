import { http } from 'msw';
import type { LoginRequest, RegisterRequest } from '@/api/types';
import { getDb, updateDb } from '@/mocks/db';
import {
  getAuthenticatedUser,
  jsonError,
  jsonOk,
  makeMockJwt,
  toPublicUser,
} from '@/mocks/helpers';
import type { MockUserRecord } from '@/mocks/seed';

const loginAttempts = new Map<string, number[]>();

export const authHandlers = [
  http.get('*/health', () => jsonOk({ status: 'ok' })),

  http.post('*/api/v1/auth/login', async ({ request }) => {
    let body: Partial<LoginRequest>;
    try {
      body = (await request.json()) as Partial<LoginRequest>;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Malformed JSON');
    }

    const email = (body.email ?? '').trim().toLowerCase();
    const password = body.password ?? '';

    if (!email || !password) {
      return jsonError(422, 'VALIDATION_ERROR', 'Email and password are required', [
        { field: 'email', message: 'Required' },
      ]);
    }

    // Rate limit: 5 failed attempts per minute per email
    const now = Date.now();
    const recent = (loginAttempts.get(email) ?? []).filter((ts) => now - ts < 60_000);
    if (recent.length >= 5) {
      const oldest = recent[0];
      const retryAfter = Math.max(1, Math.ceil((60_000 - (now - oldest)) / 1000));
      return jsonError(429, 'RATE_LIMITED', 'Too many login attempts', {
        retry_after_seconds: retryAfter,
      });
    }

    const db = getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !user.is_active || user.password !== password) {
      recent.push(now);
      loginAttempts.set(email, recent);
      return jsonError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    loginAttempts.delete(email);
    const loginTime = new Date().toISOString();
    updateDb((draft) => {
      const target = draft.users.find((u) => u.id === user.id);
      if (target) target.last_login_at = loginTime;
    });

    const updatedUser = getDb().users.find((u) => u.id === user.id) ?? user;
    return jsonOk({
      access_token: makeMockJwt(updatedUser),
      token_type: 'bearer',
      expires_in: 7200,
      user: toPublicUser(updatedUser),
    });
  }),

  http.post('*/api/v1/auth/register', async ({ request }) => {
    let body: Partial<RegisterRequest>;
    try {
      body = (await request.json()) as Partial<RegisterRequest>;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Malformed JSON');
    }

    const role = body.role;
    if (role !== 'CUSTOMER' && role !== 'SUPPLIER') {
      return jsonError(422, 'VALIDATION_ERROR', 'Only CUSTOMER or SUPPLIER can self-register', [
        { field: 'role', message: 'Must be CUSTOMER or SUPPLIER' },
      ]);
    }

    if (!body.password || body.password.length < 8) {
      return jsonError(422, 'VALIDATION_ERROR', 'Password must be at least 8 characters', [
        { field: 'password', message: 'Min 8 characters' },
      ]);
    }

    if (role === 'SUPPLIER' && !body.supplier_profile) {
      return jsonError(422, 'VALIDATION_ERROR', 'supplier_profile is required for SUPPLIER', [
        { field: 'supplier_profile', message: 'Required' },
      ]);
    }

    const email = (body.email ?? '').trim().toLowerCase();
    const phone = (body.phone ?? '').trim();
    const db = getDb();

    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      return jsonError(409, 'DUPLICATE', 'Email already registered', { field: 'email' });
    }
    if (db.users.some((u) => u.phone === phone)) {
      return jsonError(409, 'DUPLICATE', 'Phone already registered', { field: 'phone' });
    }

    const newUser: MockUserRecord = {
      id: crypto.randomUUID(),
      full_name: (body.full_name ?? '').trim(),
      email,
      phone,
      password: body.password,
      role,
      preferred_lang: body.preferred_lang === 'ar' ? 'ar' : 'fr',
      is_active: true,
      is_available: null,
      assigned_warehouse: null,
      supplier_profile:
        role === 'SUPPLIER' && body.supplier_profile
          ? {
              farm_name_fr: body.supplier_profile.farm_name_fr,
              farm_name_ar: body.supplier_profile.farm_name_ar,
              wilaya_code: body.supplier_profile.wilaya_code,
              address: body.supplier_profile.address,
              description_fr: body.supplier_profile.description_fr,
              description_ar: body.supplier_profile.description_ar,
              logo_url: body.supplier_profile.logo_url ?? null,
              is_verified: false,
            }
          : null,
      created_at: new Date().toISOString(),
      last_login_at: new Date().toISOString(),
    };

    updateDb((draft) => {
      draft.users.push(newUser);
    });

    return jsonOk(
      {
        access_token: makeMockJwt(newUser),
        token_type: 'bearer',
        expires_in: 7200,
        user: toPublicUser(newUser),
      },
      201,
    );
  }),

  http.get('*/api/v1/auth/me', ({ request }) => {
    const auth = getAuthenticatedUser(request);
    if (auth.error) return auth.error;
    return jsonOk(toPublicUser(auth.user));
  }),
];
