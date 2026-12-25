import Decimal from 'decimal.js';
import { http } from 'msw';
import type {
  Category,
  SeasonalImportReport,
  SupplierProduct,
  User,
  UserRole,
  Warehouse,
} from '@/api/types';
import type {
  CreateAdminUserRequest,
  CreateCategoryRequest,
  CreateWarehouseRequest,
  UpdateAdminProductRequest,
  UpdateAdminUserRequest,
  UpdateCategoryRequest,
  UpdateWarehouseRequest,
} from '@/api/admin';
import { getDb, updateDb } from '@/mocks/db';
import { getAuthenticatedUser, jsonError, jsonOk, toPublicUser } from '@/mocks/helpers';
import type { MockUserRecord } from '@/mocks/seed';

function getAdmin(request: Request) {
  const auth = getAuthenticatedUser(request);
  if (auth.error) return { error: auth.error };
  if (auth.user.role !== 'ADMIN') {
    return { error: jsonError(403, 'FORBIDDEN', 'Only administrators can access this resource') };
  }
  return { user: auth.user };
}

function normalizeName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export const adminHandlers = [
  // USERS
  http.get('*/api/v1/admin/users', ({ request }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    const url = new URL(request.url);
    const role = url.searchParams.get('role') as UserRole | null;
    const isActiveParam = url.searchParams.get('is_active');
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('page_size') ?? 20) || 20),
    );

    let users = getDb().users.slice();
    if (role) users = users.filter((u) => u.role === role);
    if (isActiveParam === 'true') users = users.filter((u) => u.is_active);
    if (isActiveParam === 'false') users = users.filter((u) => !u.is_active);
    if (q) {
      users = users.filter(
        (u) =>
          u.full_name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.phone.toLowerCase().includes(q) ||
          (u.supplier_profile?.farm_name_fr ?? '').toLowerCase().includes(q) ||
          (u.supplier_profile?.farm_name_ar ?? '').toLowerCase().includes(q),
      );
    }

    const total = users.length;
    const items = users
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice((page - 1) * pageSize, page * pageSize)
      .map(toPublicUser);

    return jsonOk({ items, page, page_size: pageSize, total });
  }),

  http.post('*/api/v1/admin/users', async ({ request }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    let body: CreateAdminUserRequest;
    try {
      body = (await request.json()) as CreateAdminUserRequest;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    if (!body.full_name?.trim() || !body.email?.trim() || !body.phone?.trim() || !body.password) {
      return jsonError(422, 'VALIDATION_ERROR', 'Missing required user fields');
    }

    const db = getDb();
    const emailNorm = body.email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === emailNorm)) {
      return jsonError(409, 'DUPLICATE', 'Email already in use');
    }

    const wh = body.assigned_warehouse_id
      ? db.warehouses.find((w) => w.id === body.assigned_warehouse_id) ?? null
      : null;

    const record: MockUserRecord = {
      id: crypto.randomUUID(),
      full_name: body.full_name.trim(),
      email: emailNorm,
      phone: body.phone.trim(),
      password: body.password,
      role: body.role,
      preferred_lang: 'fr',
      is_active: true,
      is_available: body.role === 'DELIVERY_AGENT' ? true : null,
      assigned_warehouse: wh
        ? { id: wh.id, code: wh.code, name_fr: wh.name_fr, type: wh.type }
        : null,
      supplier_profile: null,
      created_at: new Date().toISOString(),
      last_login_at: null,
    };

    updateDb((draft) => {
      draft.users.push(record);
    });

    return jsonOk(toPublicUser(record), 201);
  }),

  http.patch('*/api/v1/admin/users/:userId', async ({ request, params }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    let body: UpdateAdminUserRequest;
    try {
      body = (await request.json()) as UpdateAdminUserRequest;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const db = getDb();
    const existing = db.users.find((u) => u.id === params.userId);
    if (!existing) return jsonError(404, 'NOT_FOUND', 'User not found');

    let updated: User | undefined;
    updateDb((draft) => {
      const target = draft.users.find((u) => u.id === existing.id);
      if (!target) return;
      if (body.full_name !== undefined) target.full_name = body.full_name.trim();
      if (body.phone !== undefined) target.phone = body.phone.trim();
      if (body.is_active !== undefined) target.is_active = Boolean(body.is_active);
      if (body.assigned_warehouse_id !== undefined) {
        const wh = body.assigned_warehouse_id
          ? draft.warehouses.find((w) => w.id === body.assigned_warehouse_id) ?? null
          : null;
        target.assigned_warehouse = wh
          ? { id: wh.id, code: wh.code, name_fr: wh.name_fr, type: wh.type }
          : null;
      }
      updated = toPublicUser(target);
    });

    return jsonOk(updated ?? toPublicUser(existing));
  }),

  http.post('*/api/v1/admin/suppliers/:supplierId/verify', async ({ request, params }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    let body: { is_verified?: boolean };
    try {
      body = (await request.json()) as { is_verified?: boolean };
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const db = getDb();
    const existing = db.users.find(
      (u) => u.id === params.supplierId && u.role === 'SUPPLIER' && u.supplier_profile,
    );
    if (!existing) return jsonError(404, 'NOT_FOUND', 'Supplier not found');

    let updated: User | undefined;
    updateDb((draft) => {
      const target = draft.users.find((u) => u.id === existing.id);
      if (!target || !target.supplier_profile) return;
      target.supplier_profile.is_verified = Boolean(body.is_verified);
      updated = toPublicUser(target);
    });

    return jsonOk(updated ?? toPublicUser(existing));
  }),

  // PRODUCTS
  http.get('*/api/v1/admin/products', ({ request }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    const url = new URL(request.url);
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const isActiveParam = url.searchParams.get('is_active');
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('page_size') ?? 20) || 20),
    );

    let items = getDb().products.slice();
    if (isActiveParam === 'true') items = items.filter((p) => p.is_active);
    if (isActiveParam === 'false') items = items.filter((p) => !p.is_active);
    if (q) {
      items = items.filter(
        (p) =>
          p.name_fr.toLowerCase().includes(q) ||
          p.name_ar.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q),
      );
    }

    const total = items.length;
    const paged = items
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .slice((page - 1) * pageSize, page * pageSize);

    return jsonOk({ items: paged, page, page_size: pageSize, total });
  }),

  http.patch('*/api/v1/admin/products/:productId', async ({ request, params }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    let body: UpdateAdminProductRequest;
    try {
      body = (await request.json()) as UpdateAdminProductRequest;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const db = getDb();
    const existing = db.products.find((p) => p.id === params.productId);
    if (!existing) return jsonError(404, 'NOT_FOUND', 'Product not found');

    let updated: SupplierProduct | undefined;
    updateDb((draft) => {
      const target = draft.products.find((p) => p.id === existing.id);
      if (!target) return;
      if (body.name_fr !== undefined) target.name_fr = body.name_fr.trim();
      if (body.name_ar !== undefined) target.name_ar = body.name_ar.trim();
      if (body.description_fr !== undefined) target.description_fr = body.description_fr.trim();
      if (body.description_ar !== undefined) target.description_ar = body.description_ar.trim();
      if (body.base_price_dzd !== undefined) {
        try {
          const dec = new Decimal(body.base_price_dzd);
          if (dec.gt(0)) target.base_price_dzd = dec.toFixed(2);
        } catch {
          // ignore invalid decimal
        }
      }
      if (body.is_active !== undefined) target.is_active = Boolean(body.is_active);
      target.updated_at = new Date().toISOString();
      updated = { ...target };
    });

    return jsonOk(updated ?? existing);
  }),

  // CATEGORIES
  http.get('*/api/v1/admin/categories', ({ request }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;
    const sorted = getDb()
      .categories.slice()
      .sort((a, b) => a.sort_order - b.sort_order);
    return jsonOk(sorted);
  }),

  http.post('*/api/v1/admin/categories', async ({ request }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    let body: CreateCategoryRequest;
    try {
      body = (await request.json()) as CreateCategoryRequest;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    if (!body.slug?.trim() || !body.name_fr?.trim() || !body.name_ar?.trim()) {
      return jsonError(422, 'VALIDATION_ERROR', 'Missing required category fields');
    }

    const db = getDb();
    const slugNorm = body.slug.trim().toLowerCase();
    if (db.categories.some((c) => c.slug.toLowerCase() === slugNorm)) {
      return jsonError(409, 'DUPLICATE', 'Category slug already exists');
    }

    const newCat: Category = {
      id: crypto.randomUUID(),
      slug: slugNorm,
      name_fr: body.name_fr.trim(),
      name_ar: body.name_ar.trim(),
      parent_id: body.parent_id ?? null,
      sort_order: Number(body.sort_order) || 0,
    };

    updateDb((draft) => {
      draft.categories.push(newCat);
    });

    return jsonOk(newCat, 201);
  }),

  http.patch('*/api/v1/admin/categories/:categoryId', async ({ request, params }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    let body: UpdateCategoryRequest;
    try {
      body = (await request.json()) as UpdateCategoryRequest;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const db = getDb();
    const existing = db.categories.find((c) => c.id === params.categoryId);
    if (!existing) return jsonError(404, 'NOT_FOUND', 'Category not found');

    let updated: Category | undefined;
    updateDb((draft) => {
      const target = draft.categories.find((c) => c.id === existing.id);
      if (!target) return;
      if (body.slug !== undefined) target.slug = body.slug.trim().toLowerCase();
      if (body.name_fr !== undefined) target.name_fr = body.name_fr.trim();
      if (body.name_ar !== undefined) target.name_ar = body.name_ar.trim();
      if (body.parent_id !== undefined) target.parent_id = body.parent_id;
      if (body.sort_order !== undefined) target.sort_order = Number(body.sort_order) || 0;
      updated = { ...target };
    });

    return jsonOk(updated ?? existing);
  }),

  http.delete('*/api/v1/admin/categories/:categoryId', ({ request, params }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    const db = getDb();
    const exists = db.categories.some((c) => c.id === params.categoryId);
    if (!exists) return jsonError(404, 'NOT_FOUND', 'Category not found');
    const used = db.products.some((p) => p.category_id === params.categoryId);
    if (used) {
      return jsonError(409, 'STATE_CONFLICT', 'Category is still linked to products');
    }

    updateDb((draft) => {
      draft.categories = draft.categories.filter((c) => c.id !== params.categoryId);
    });

    return jsonOk({ deleted: true });
  }),

  // WILAYAS
  http.get('*/api/v1/admin/wilayas', ({ request }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;
    return jsonOk(getDb().wilayas.slice().sort((a, b) => a.code - b.code));
  }),

  http.patch('*/api/v1/admin/wilayas/:code', async ({ request, params }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    let body: { is_served?: boolean };
    try {
      body = (await request.json()) as { is_served?: boolean };
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const codeNum = Number(params.code);
    const db = getDb();
    const existing = db.wilayas.find((w) => w.code === codeNum);
    if (!existing) return jsonError(404, 'NOT_FOUND', 'Wilaya not found');

    updateDb((draft) => {
      const target = draft.wilayas.find((w) => w.code === codeNum);
      if (!target) return;
      target.is_served = Boolean(body.is_served);
    });

    return jsonOk({ ...existing, is_served: Boolean(body.is_served) });
  }),

  // WAREHOUSES
  http.get('*/api/v1/admin/warehouses', ({ request }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;
    return jsonOk(getDb().warehouses.slice());
  }),

  http.post('*/api/v1/admin/warehouses', async ({ request }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    let body: CreateWarehouseRequest;
    try {
      body = (await request.json()) as CreateWarehouseRequest;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    if (!body.code?.trim() || !body.name_fr?.trim() || !body.name_ar?.trim()) {
      return jsonError(422, 'VALIDATION_ERROR', 'Missing required warehouse fields');
    }

    const db = getDb();
    const codeNorm = body.code.trim().toUpperCase();
    if (db.warehouses.some((w) => w.code.toUpperCase() === codeNorm)) {
      return jsonError(409, 'DUPLICATE', 'Warehouse code already exists');
    }

    const newWh: Warehouse = {
      id: crypto.randomUUID(),
      code: codeNorm,
      name_fr: body.name_fr.trim(),
      name_ar: body.name_ar.trim(),
      type: body.type,
      region: body.region,
      wilaya_code: body.wilaya_code ?? null,
      parent_rdc_id: body.parent_rdc_id ?? null,
      address: body.address?.trim() ?? '',
      latitude: body.latitude?.trim() || '36.7538',
      longitude: body.longitude?.trim() || '3.0588',
      is_active: true,
    };

    updateDb((draft) => {
      draft.warehouses.push(newWh);
    });

    return jsonOk(newWh, 201);
  }),

  http.patch('*/api/v1/admin/warehouses/:warehouseId', async ({ request, params }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    let body: UpdateWarehouseRequest;
    try {
      body = (await request.json()) as UpdateWarehouseRequest;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const db = getDb();
    const existing = db.warehouses.find((w) => w.id === params.warehouseId);
    if (!existing) return jsonError(404, 'NOT_FOUND', 'Warehouse not found');

    let updated: Warehouse | undefined;
    updateDb((draft) => {
      const target = draft.warehouses.find((w) => w.id === existing.id);
      if (!target) return;
      if (body.code !== undefined) target.code = body.code.trim().toUpperCase();
      if (body.name_fr !== undefined) target.name_fr = body.name_fr.trim();
      if (body.name_ar !== undefined) target.name_ar = body.name_ar.trim();
      if (body.type !== undefined) target.type = body.type;
      if (body.region !== undefined) target.region = body.region;
      if (body.wilaya_code !== undefined) target.wilaya_code = body.wilaya_code;
      if (body.parent_rdc_id !== undefined) target.parent_rdc_id = body.parent_rdc_id;
      if (body.address !== undefined) target.address = body.address.trim();
      if (body.latitude !== undefined) target.latitude = body.latitude.trim();
      if (body.longitude !== undefined) target.longitude = body.longitude.trim();
      if (body.is_active !== undefined) target.is_active = Boolean(body.is_active);
      updated = { ...target };
    });

    return jsonOk(updated ?? existing);
  }),

  // SEASONAL CSV IMPORT
  http.post('*/api/v1/admin/seasonal-produce/import', async ({ request }) => {
    const admin = getAdmin(request);
    if (admin.error) return admin.error;

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Expected multipart/form-data with "file" field');
    }

    const file = formData.get('file');
    if (!(file instanceof File)) {
      return jsonError(422, 'VALIDATION_ERROR', 'Missing CSV file');
    }

    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const rejectedRows: SeasonalImportReport['rejected_rows'] = [];
    let inserted = 0;
    let updated = 0;
    let unchanged = 0;
    let linkedProducts = 0;
    const validTypes = new Set(['FRUIT', 'VEGETABLE', 'OTHER']);

    // Skip optional header row
    const startIdx =
      lines.length > 0 && /name|nom|produit/i.test(lines[0]) ? 1 : 0;

    updateDb((draft) => {
      for (let i = startIdx; i < lines.length; i += 1) {
        const raw = lines[i];
        const parts = raw.split(/[;,]/).map((p) => p.trim());
        const [nameDisplay, rawType, rawMask] = parts;
        if (!nameDisplay || !rawType || !rawMask) {
          rejectedRows.push({
            line: i + 1,
            raw,
            reason: 'Expected 3 columns: name, type (FRUIT|VEGETABLE|OTHER), months_mask (1..4095)',
          });
          continue;
        }
        const produceType = rawType.toUpperCase();
        const monthsMask = Number(rawMask);
        if (!validTypes.has(produceType)) {
          rejectedRows.push({
            line: i + 1,
            raw,
            reason: `Invalid produce_type "${rawType}"`,
          });
          continue;
        }
        if (!Number.isInteger(monthsMask) || monthsMask < 1 || monthsMask > 4095) {
          rejectedRows.push({
            line: i + 1,
            raw,
            reason: `Invalid months_mask "${rawMask}" (must be integer 1..4095)`,
          });
          continue;
        }

        const norm = normalizeName(nameDisplay);
        const existing = draft.seasonalProduce.find((s) => s.name_normalized === norm);
        if (existing) {
          if (existing.produce_type === produceType && existing.months_mask === monthsMask) {
            unchanged += 1;
          } else {
            existing.produce_type = produceType as 'FRUIT' | 'VEGETABLE' | 'OTHER';
            existing.months_mask = monthsMask;
            updated += 1;
          }
        } else {
          const newId = crypto.randomUUID();
          draft.seasonalProduce.push({
            id: newId,
            name_display: nameDisplay,
            name_normalized: norm,
            produce_type: produceType as 'FRUIT' | 'VEGETABLE' | 'OTHER',
            months_mask: monthsMask,
          });
          inserted += 1;
          const matchingProducts = draft.products.filter(
            (p) => !p.seasonal_produce_id && normalizeName(p.name_fr).includes(norm),
          );
          for (const p of matchingProducts) {
            p.seasonal_produce_id = newId;
            linkedProducts += 1;
          }
        }
      }
    });

    const report: SeasonalImportReport = {
      rows_read: Math.max(0, lines.length - startIdx),
      inserted,
      updated,
      unchanged,
      rejected: rejectedRows.length,
      linked_products: linkedProducts,
      rejected_rows: rejectedRows,
    };

    return jsonOk(report);
  }),
];
