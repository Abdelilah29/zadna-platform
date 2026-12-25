import Decimal from 'decimal.js';
import { z } from 'zod';
import { http } from 'msw';
import type {
  SubOrderStatus,
  SupplierDashboard,
  SupplierProduct,
  SupplierSubOrderItem,
} from '@/api/types';
import type {
  CreateSupplierProductRequest,
  UpdateSupplierProductRequest,
} from '@/api/supplier';
import { getDb, updateDb } from '@/mocks/db';
import { getAuthenticatedUser, jsonError, jsonOk } from '@/mocks/helpers';

const positiveMoneySchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/)
  .refine(isDecimalPositive);
const positiveQuantitySchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,3})?$/)
  .refine(isDecimalPositive);
const nonNegativeQuantitySchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,3})?$/)
  .refine(isDecimalNonNegative);
const imageUrlSchema = z
  .string()
  .trim()
  .nullable()
  .refine((value) => {
    if (value === null || value === '') return true;
    if (/^\/products\/[a-z0-9-]+\.jpg$/i.test(value)) return true;
    try {
      return ['http:', 'https:'].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  });

const supplierProductFieldsSchema = z.object({
  sku: z.string().trim().min(2).max(40),
  name_fr: z.string().trim().min(2).max(120),
  name_ar: z.string().trim().min(2).max(120),
  description_fr: z.string().trim().max(500),
  description_ar: z.string().trim().max(500),
  category_id: z.string().trim().min(1),
  unit_type: z.enum(['UNIT', 'WEIGHT_KG']),
  base_price_dzd: positiveMoneySchema,
  qty_step: positiveQuantitySchema,
  min_order_qty: positiveQuantitySchema,
  is_fresh: z.boolean(),
  antigaspi_stock_threshold: nonNegativeQuantitySchema,
  image_url: imageUrlSchema,
});

const createSupplierProductSchema = supplierProductFieldsSchema.strict();
const updateSupplierProductSchema = supplierProductFieldsSchema
  .partial()
  .extend({ is_active: z.boolean().optional() })
  .strict();

export function getSupplierAllowedTransitions(status: SubOrderStatus): SubOrderStatus[] {
  switch (status) {
    case 'PENDING':
      return ['CONFIRMED', 'REJECTED'];
    case 'CONFIRMED':
      return ['PREPARING'];
    case 'PREPARING':
      return ['READY'];
    default:
      return [];
  }
}

function getSupplier(request: Request) {
  const auth = getAuthenticatedUser(request);
  if (auth.error) return { error: auth.error };
  if (auth.user.role !== 'SUPPLIER') {
    return { error: jsonError(403, 'FORBIDDEN', 'Only suppliers can access this resource') };
  }
  return { user: auth.user };
}

function makeEmptySubOrderCounts(): Record<SubOrderStatus, number> {
  return {
    PENDING: 0,
    CONFIRMED: 0,
    REJECTED: 0,
    PREPARING: 0,
    READY: 0,
    OUT_FOR_DELIVERY: 0,
    DELIVERED: 0,
    CANCELLED: 0,
  };
}

function isDecimalPositive(raw: unknown): boolean {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  try {
    return new Decimal(raw).gt(0);
  } catch {
    return false;
  }
}

function isDecimalNonNegative(raw: unknown): boolean {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  try {
    return new Decimal(raw).gte(0);
  } catch {
    return false;
  }
}

function hasWholeUnitQuantities(
  body: {
    qty_step?: string;
    min_order_qty?: string;
    antigaspi_stock_threshold?: string;
  },
  unitType: 'UNIT' | 'WEIGHT_KG',
): boolean {
  if (unitType !== 'UNIT') return true;
  return [body.qty_step, body.min_order_qty, body.antigaspi_stock_threshold]
    .filter((value): value is string => value !== undefined)
    .every((value) => new Decimal(value).isInteger());
}

export const supplierHandlers = [
  http.get('*/api/v1/suppliers/dashboard', ({ request }) => {
    const supplier = getSupplier(request);
    if (supplier.error) return supplier.error;

    const db = getDb();
    const myProducts = db.products.filter((p) => p.supplier?.id === supplier.user.id);
    const mySubOrders = db.subOrders.filter((so) => so.supplier_id === supplier.user.id);

    const counts = makeEmptySubOrderCounts();
    let revenueDelivered = new Decimal(0);

    for (const so of mySubOrders) {
      counts[so.status] += 1;
      if (so.status === 'DELIVERED') {
        revenueDelivered = revenueDelivered.plus(new Decimal(so.total_dzd));
      }
    }

    const payload: SupplierDashboard = {
      sub_orders: counts,
      products_total: myProducts.length,
      products_active: myProducts.filter((p) => p.is_active).length,
      revenue_delivered_dzd: revenueDelivered.toFixed(2),
      is_verified: Boolean(supplier.user.supplier_profile?.is_verified),
    };

    return jsonOk(payload);
  }),

  http.get('*/api/v1/suppliers/products', ({ request }) => {
    const supplier = getSupplier(request);
    if (supplier.error) return supplier.error;

    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('page_size') ?? 20) || 20),
    );
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const isActiveParam = url.searchParams.get('is_active');

    let items = getDb()
      .products.filter((p) => p.supplier?.id === supplier.user.id)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

    if (isActiveParam === 'true') {
      items = items.filter((p) => p.is_active);
    } else if (isActiveParam === 'false') {
      items = items.filter((p) => !p.is_active);
    }

    if (q) {
      items = items.filter(
        (p) =>
          p.name_fr.toLowerCase().includes(q) ||
          p.name_ar.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q),
      );
    }

    const total = items.length;
    const paged = items.slice((page - 1) * pageSize, page * pageSize);

    return jsonOk({ items: paged, page, page_size: pageSize, total });
  }),

  http.post('*/api/v1/suppliers/products', async ({ request }) => {
    const supplier = getSupplier(request);
    if (supplier.error) return supplier.error;

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const parsedBody = createSupplierProductSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return jsonError(422, 'VALIDATION_ERROR', 'Invalid product fields', parsedBody.error.issues);
    }
    const body: CreateSupplierProductRequest = parsedBody.data;
    if (!hasWholeUnitQuantities(body, body.unit_type)) {
      return jsonError(422, 'VALIDATION_ERROR', 'Unit quantities must be whole numbers');
    }

    const db = getDb();
    const skuNormalized = body.sku.trim().toUpperCase();
    if (db.products.some((p) => p.sku.toUpperCase() === skuNormalized)) {
      return jsonError(409, 'DUPLICATE', 'SKU already exists', { sku: skuNormalized });
    }

    const category = db.categories.find((c) => c.id === body.category_id);
    if (!category) {
      return jsonError(404, 'NOT_FOUND', 'Category not found');
    }

    const now = new Date().toISOString();
    const profile = supplier.user.supplier_profile;
    const newProduct: SupplierProduct = {
      id: crypto.randomUUID(),
      sku: skuNormalized,
      name_fr: body.name_fr.trim(),
      name_ar: body.name_ar.trim(),
      description_fr: (body.description_fr ?? '').trim(),
      description_ar: (body.description_ar ?? '').trim(),
      category_id: category.id,
      unit_type: body.unit_type,
      base_price_dzd: new Decimal(body.base_price_dzd).toFixed(2),
      qty_step:
        body.unit_type === 'UNIT'
          ? new Decimal(body.qty_step).toFixed(0)
          : new Decimal(body.qty_step).toFixed(3),
      min_order_qty:
        body.unit_type === 'UNIT'
          ? new Decimal(body.min_order_qty).toFixed(0)
          : new Decimal(body.min_order_qty).toFixed(3),
      is_fresh: Boolean(body.is_fresh),
      antigaspi_stock_threshold:
        body.unit_type === 'UNIT'
          ? new Decimal(body.antigaspi_stock_threshold || '0').toFixed(0)
          : new Decimal(body.antigaspi_stock_threshold || '0').toFixed(3),
      seasonal_produce_id: null,
      image_url: body.image_url?.trim() || null,
      is_active: true,
      created_at: now,
      updated_at: now,
      supplier: {
        id: supplier.user.id,
        farm_name_fr: profile?.farm_name_fr ?? supplier.user.full_name,
        farm_name_ar: profile?.farm_name_ar ?? supplier.user.full_name,
        wilaya_code: profile?.wilaya_code ?? 16,
      },
    };

    updateDb((draft) => {
      draft.products.push(newProduct);
    });

    return jsonOk(newProduct, 201);
  }),

  http.patch('*/api/v1/suppliers/products/:productId', async ({ request, params }) => {
    const supplier = getSupplier(request);
    if (supplier.error) return supplier.error;

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const parsedBody = updateSupplierProductSchema.safeParse(rawBody);
    if (!parsedBody.success || Object.keys(parsedBody.data ?? {}).length === 0) {
      return jsonError(
        422,
        'VALIDATION_ERROR',
        'Invalid product fields',
        parsedBody.success ? null : parsedBody.error.issues,
      );
    }
    const body: UpdateSupplierProductRequest = parsedBody.data;

    const db = getDb();
    const existing = db.products.find(
      (p) => p.id === params.productId && p.supplier?.id === supplier.user.id,
    );
    if (!existing) {
      return jsonError(404, 'NOT_FOUND', 'Product not found');
    }

    const nextUnitType = body.unit_type ?? existing.unit_type;
    if (
      !hasWholeUnitQuantities(
        {
          qty_step: body.qty_step ?? existing.qty_step,
          min_order_qty: body.min_order_qty ?? existing.min_order_qty,
          antigaspi_stock_threshold:
            body.antigaspi_stock_threshold ?? existing.antigaspi_stock_threshold,
        },
        nextUnitType,
      )
    ) {
      return jsonError(422, 'VALIDATION_ERROR', 'Unit quantities must be whole numbers');
    }

    if (body.sku !== undefined) {
      const normalized = body.sku.toUpperCase();
      if (
        db.products.some(
          (p) => p.id !== existing.id && p.sku.toUpperCase() === normalized,
        )
      ) {
        return jsonError(409, 'DUPLICATE', 'SKU already exists', { sku: normalized });
      }
    }

    if (body.category_id !== undefined && !db.categories.some((c) => c.id === body.category_id)) {
      return jsonError(404, 'NOT_FOUND', 'Category not found');
    }

    let updated: SupplierProduct | undefined;
    updateDb((draft) => {
      const target = draft.products.find((p) => p.id === existing.id);
      if (!target) return;
      if (body.sku !== undefined) target.sku = body.sku.toUpperCase();
      if (body.name_fr !== undefined) target.name_fr = body.name_fr;
      if (body.name_ar !== undefined) target.name_ar = body.name_ar;
      if (body.description_fr !== undefined) target.description_fr = body.description_fr;
      if (body.description_ar !== undefined) target.description_ar = body.description_ar;
      if (body.category_id !== undefined) target.category_id = body.category_id;
      if (body.unit_type !== undefined) target.unit_type = body.unit_type;
      if (body.base_price_dzd !== undefined) {
        target.base_price_dzd = new Decimal(body.base_price_dzd).toFixed(2);
      }
      if (body.qty_step !== undefined) {
        target.qty_step =
          nextUnitType === 'UNIT'
            ? new Decimal(body.qty_step).toFixed(0)
            : new Decimal(body.qty_step).toFixed(3);
      }
      if (body.min_order_qty !== undefined) {
        target.min_order_qty =
          nextUnitType === 'UNIT'
            ? new Decimal(body.min_order_qty).toFixed(0)
            : new Decimal(body.min_order_qty).toFixed(3);
      }
      if (body.is_fresh !== undefined) target.is_fresh = body.is_fresh;
      if (body.antigaspi_stock_threshold !== undefined) {
        target.antigaspi_stock_threshold =
          nextUnitType === 'UNIT'
            ? new Decimal(body.antigaspi_stock_threshold).toFixed(0)
            : new Decimal(body.antigaspi_stock_threshold).toFixed(3);
      }
      if (body.image_url !== undefined) target.image_url = body.image_url || null;
      if (body.is_active !== undefined) target.is_active = body.is_active;
      target.updated_at = new Date().toISOString();
      updated = { ...target };
    });

    return jsonOk(updated ?? existing);
  }),

  http.delete('*/api/v1/suppliers/products/:productId', ({ request, params }) => {
    const supplier = getSupplier(request);
    if (supplier.error) return supplier.error;

    const db = getDb();
    const existing = db.products.find(
      (p) => p.id === params.productId && p.supplier?.id === supplier.user.id,
    );
    if (!existing) {
      return jsonError(404, 'NOT_FOUND', 'Product not found');
    }

    let updated: SupplierProduct | undefined;
    updateDb((draft) => {
      const target = draft.products.find((p) => p.id === existing.id);
      if (!target) return;
      target.is_active = false;
      target.updated_at = new Date().toISOString();
      updated = { ...target };
    });

    return jsonOk(updated ?? { ...existing, is_active: false });
  }),

  http.get('*/api/v1/suppliers/sub-orders', ({ request }) => {
    const supplier = getSupplier(request);
    if (supplier.error) return supplier.error;

    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('page_size') ?? 20) || 20),
    );
    const statusFilter = url.searchParams.get('status') as SubOrderStatus | null;

    const db = getDb();
    let list = db.subOrders.filter((so) => so.supplier_id === supplier.user.id);
    if (statusFilter) {
      list = list.filter((so) => so.status === statusFilter);
    }

    const mapped: SupplierSubOrderItem[] = list
      .map((so) => {
        const order = db.orders.find((o) => o.id === so.order_id);
        const customer = order ? db.users.find((u) => u.id === order.customer_id) : undefined;
        return {
          id: so.id,
          sub_order_number: so.sub_order_number,
          status: so.status,
          created_at: order?.created_at ?? new Date().toISOString(),
          customer: { full_name: customer?.full_name ?? 'Client ZADNA' },
          items: so.items,
          total_dzd: so.total_dzd,
          allowed_transitions: getSupplierAllowedTransitions(so.status),
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

    const total = mapped.length;
    const paged = mapped.slice((page - 1) * pageSize, page * pageSize);

    return jsonOk({ items: paged, page, page_size: pageSize, total });
  }),
];
