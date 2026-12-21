import Decimal from 'decimal.js';
import { http } from 'msw';
import type { AvailabilityStatus, InventoryStatus, Product, SupplierProduct } from '@/api/types';
import { getDb } from '@/mocks/db';
import type { MockDb } from '@/mocks/seed';
import { jsonError, jsonOk } from '@/mocks/helpers';

export function buildCatalogProduct(
  db: MockDb,
  sp: SupplierProduct,
  localWarehouseId: string,
  parentRdcId: string | null,
): Product {
  const category = db.categories.find((c) => c.id === sp.category_id) ?? db.categories[0];
  const localInv = db.inventories.find(
    (inv) => inv.warehouse_id === localWarehouseId && inv.product_id === sp.id,
  );
  const rdcInv = parentRdcId
    ? db.inventories.find((inv) => inv.warehouse_id === parentRdcId && inv.product_id === sp.id)
    : undefined;

  const localAvail = new Decimal(localInv?.available_qty ?? '0');
  const rdcAvail = new Decimal(rdcInv?.available_qty ?? '0');
  const minThreshold = new Decimal(localInv?.min_threshold ?? '0');

  let availability: AvailabilityStatus = 'UNAVAILABLE';
  if (localAvail.gt(0)) {
    availability = 'IN_STOCK';
  } else if (rdcAvail.gt(0)) {
    availability = 'COMING_SOON';
  }

  let stockStatus: InventoryStatus = 'OUT_OF_STOCK';
  if (localAvail.gt(0)) {
    stockStatus = localAvail.lte(minThreshold) ? 'LOW_STOCK' : 'AVAILABLE';
  }

  // Anti-gaspi rule (PDF §7.2): is_fresh AND (now - harvested_at > hours) AND available_qty > threshold
  const threshold = new Decimal(sp.antigaspi_stock_threshold);
  const harvestedAt = localInv?.harvested_at ? new Date(localInv.harvested_at).getTime() : null;
  const ageHours = harvestedAt !== null ? (Date.now() - harvestedAt) / 3600_000 : 0;
  const antigaspiActive =
    sp.is_fresh &&
    harvestedAt !== null &&
    ageHours > db.settings.antigaspi_hours &&
    localAvail.gt(threshold);

  const basePrice = new Decimal(sp.base_price_dzd);
  const discountPct = new Decimal(db.settings.antigaspi_discount_pct);
  const effectivePrice = antigaspiActive
    ? basePrice
        .mul(new Decimal(1).minus(discountPct.div(100)))
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    : basePrice;

  // Seasonality bitmask (bit 0 = Jan .. bit 11 = Dec)
  const monthBit = 1 << new Date().getUTCMonth();
  const seasonal = sp.seasonal_produce_id
    ? db.seasonalProduce.find((s) => s.id === sp.seasonal_produce_id)
    : undefined;
  const isInSeason = seasonal ? (seasonal.months_mask & monthBit) !== 0 : false;

  const supplierRef = sp.supplier ?? {
    id: 'unknown',
    farm_name_fr: 'Producteur local',
    farm_name_ar: 'منتج محلي',
    wilaya_code: 16,
  };

  return {
    id: sp.id,
    sku: sp.sku,
    name_fr: sp.name_fr,
    name_ar: sp.name_ar,
    category: {
      id: category.id,
      slug: category.slug,
      name_fr: category.name_fr,
      name_ar: category.name_ar,
    },
    unit_type: sp.unit_type,
    qty_step: sp.qty_step,
    min_order_qty: sp.min_order_qty,
    base_price_dzd: basePrice.toFixed(2),
    effective_price_dzd: effectivePrice.toFixed(2),
    antigaspi_active: antigaspiActive,
    antigaspi_discount_pct: discountPct.toFixed(2),
    is_in_season: isInSeason,
    availability,
    stock_status: stockStatus,
    available_qty: sp.unit_type === 'UNIT' ? localAvail.toFixed(0) : localAvail.toFixed(3),
    image_url: sp.image_url,
    supplier: supplierRef,
  };
}

function resolveLocalWarehouse(db: MockDb, wilayaParam: string | null) {
  if (!wilayaParam) {
    return {
      error: jsonError(422, 'VALIDATION_ERROR', 'wilaya query parameter is required', [
        { field: 'wilaya', message: 'Required' },
      ]),
    };
  }
  const wilayaCode = Number(wilayaParam);
  if (!Number.isInteger(wilayaCode) || wilayaCode < 1 || wilayaCode > 58) {
    return {
      error: jsonError(422, 'VALIDATION_ERROR', 'Invalid wilaya code', [
        { field: 'wilaya', message: 'Must be 1..58' },
      ]),
    };
  }
  const wh = db.warehouses.find(
    (w) => w.type === 'LOCAL_WILAYA' && w.wilaya_code === wilayaCode && w.is_active,
  );
  if (!wh) {
    return {
      error: jsonError(404, 'WILAYA_NOT_SERVED', 'No active local warehouse in this wilaya', {
        wilaya_code: wilayaCode,
      }),
    };
  }
  return { warehouse: wh };
}

export const catalogHandlers = [
  http.get('*/api/v1/catalog', ({ request }) => {
    const url = new URL(request.url);
    const db = getDb();
    const resolved = resolveLocalWarehouse(db, url.searchParams.get('wilaya'));
    if (resolved.error) return resolved.error;
    const wh = resolved.warehouse;

    const categorySlug = url.searchParams.get('category')?.trim();
    const q = url.searchParams.get('q')?.trim().toLowerCase();
    const inSeason = url.searchParams.get('in_season') === 'true';
    const antigaspi = url.searchParams.get('antigaspi') === 'true';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get('page_size') ?? 20) || 20),
    );

    let items = db.products
      .filter((p) => p.is_active)
      .map((p) => buildCatalogProduct(db, p, wh.id, wh.parent_rdc_id));

    if (categorySlug) {
      items = items.filter((p) => p.category.slug === categorySlug);
    }
    if (q) {
      items = items.filter(
        (p) => p.name_fr.toLowerCase().includes(q) || p.name_ar.toLowerCase().includes(q),
      );
    }
    if (inSeason) {
      items = items.filter((p) => p.is_in_season);
    }
    if (antigaspi) {
      items = items.filter((p) => p.antigaspi_active);
    }

    const total = items.length;
    const start = (page - 1) * pageSize;
    const paged = items.slice(start, start + pageSize);

    return jsonOk({ items: paged, page, page_size: pageSize, total });
  }),

  http.get('*/api/v1/catalog/:productId/alternatives', ({ params, request }) => {
    const url = new URL(request.url);
    const db = getDb();
    const resolved = resolveLocalWarehouse(db, url.searchParams.get('wilaya'));
    if (resolved.error) return resolved.error;
    const wh = resolved.warehouse;

    const target = db.products.find((p) => p.id === params.productId && p.is_active);
    if (!target) {
      return jsonError(404, 'NOT_FOUND', 'Product not found');
    }

    const alternatives = db.products
      .filter((p) => p.is_active && p.id !== target.id && p.category_id === target.category_id)
      .map((p) => buildCatalogProduct(db, p, wh.id, wh.parent_rdc_id))
      .filter((p) => p.availability === 'IN_STOCK');

    return jsonOk({ items: alternatives });
  }),

  http.get('*/api/v1/catalog/:productId', ({ params, request }) => {
    const url = new URL(request.url);
    const db = getDb();
    const resolved = resolveLocalWarehouse(db, url.searchParams.get('wilaya'));
    if (resolved.error) return resolved.error;
    const wh = resolved.warehouse;

    const target = db.products.find((p) => p.id === params.productId && p.is_active);
    if (!target) {
      return jsonError(404, 'NOT_FOUND', 'Product not found');
    }

    return jsonOk(buildCatalogProduct(db, target, wh.id, wh.parent_rdc_id));
  }),
];
