import Decimal from 'decimal.js';
import { HttpResponse, http } from 'msw';
import type { CartItem, CreateAddressRequest, PutCartItemRequest } from '@/api/types';
import { validateQuantity } from '@/lib/quantity';
import { buildCatalogProduct } from '@/mocks/handlers/catalog';
import { getDb, updateDb } from '@/mocks/db';
import { getOrCreateCart, serializeCart } from '@/mocks/cart';
import { getAuthenticatedUser, jsonError, jsonOk, makeRequestId } from '@/mocks/helpers';

function getCustomer(request: Request) {
  const auth = getAuthenticatedUser(request);
  if (auth.error) return { error: auth.error };
  if (auth.user.role !== 'CUSTOMER') {
    return { error: jsonError(403, 'FORBIDDEN', 'Only customers can manage a cart') };
  }
  return { user: auth.user };
}

async function readJson(request: Request): Promise<PutCartItemRequest | null> {
  try {
    return (await request.json()) as PutCartItemRequest;
  } catch {
    return null;
  }
}

export const cartHandlers = [
  http.get('*/api/v1/cart', ({ request }) => {
    const customer = getCustomer(request);
    if (customer.error) return customer.error;
    return jsonOk(serializeCart(getDb(), getOrCreateCart(customer.user.id)));
  }),

  http.put('*/api/v1/cart/items', async ({ request }) => {
    const customer = getCustomer(request);
    if (customer.error) return customer.error;
    const body = await readJson(request);
    if (
      !body ||
      typeof body.product_id !== 'string' ||
      typeof body.quantity !== 'string' ||
      !Number.isInteger(body.wilaya_code)
    ) {
      return jsonError(
        422,
        'VALIDATION_ERROR',
        'product_id, quantity and wilaya_code are required',
        [{ field: 'product_id', message: 'Required' }],
      );
    }

    const db = getDb();
    const warehouse = db.warehouses.find(
      (candidate) =>
        candidate.type === 'LOCAL_WILAYA' &&
        candidate.wilaya_code === body.wilaya_code &&
        candidate.is_active,
    );
    if (!warehouse) {
      return jsonError(404, 'WILAYA_NOT_SERVED', 'No active local warehouse in this wilaya', {
        wilaya_code: body.wilaya_code,
      });
    }

    const product = db.products.find(
      (candidate) => candidate.id === body.product_id && candidate.is_active,
    );
    if (!product) return jsonError(404, 'NOT_FOUND', 'Product not found');
    if (
      !validateQuantity(body.quantity, {
        unitType: product.unit_type,
        qtyStep: product.qty_step,
        minOrderQty: product.min_order_qty,
      })
    ) {
      return jsonError(422, 'INVALID_QUANTITY', 'Invalid quantity for product', {
        product_id: product.id,
        qty_step: product.qty_step,
        min_order_qty: product.min_order_qty,
      });
    }

    const cart = getOrCreateCart(customer.user.id);
    if (cart.items.length > 0 && cart.wilaya_code !== body.wilaya_code) {
      return jsonError(409, 'CART_WILAYA_MISMATCH', 'Cart belongs to another wilaya', {
        cart_wilaya_code: cart.wilaya_code,
      });
    }

    const item = buildCartItem(
      db,
      product.id,
      body.quantity,
      warehouse.id,
      warehouse.parent_rdc_id,
    );
    if (!item) return jsonError(404, 'NOT_FOUND', 'Product not found');

    updateDb((draft) => {
      const target = draft.carts.find((candidate) => candidate.id === cart.id);
      if (!target) throw new Error(`Cart ${cart.id} disappeared during update`);
      target.wilaya_code = body.wilaya_code;
      const index = target.items.findIndex((line) => line.product.id === body.product_id);
      if (index >= 0) target.items[index] = item;
      else target.items.push(item);
    });

    return jsonOk(serializeCart(getDb(), getOrCreateCart(customer.user.id)));
  }),

  http.delete('*/api/v1/cart/items/:productId', ({ request, params }) => {
    const customer = getCustomer(request);
    if (customer.error) return customer.error;
    const cart = getDb().carts.find((candidate) => candidate.customer_id === customer.user.id);
    if (!cart || !cart.items.some((line) => line.product.id === params.productId)) {
      return jsonError(404, 'NOT_FOUND', 'Cart item not found');
    }

    updateDb((draft) => {
      const target = draft.carts.find((candidate) => candidate.id === cart.id);
      if (!target) throw new Error(`Cart ${cart.id} disappeared during update`);
      target.items = target.items.filter((line) => line.product.id !== params.productId);
      if (target.items.length === 0) target.wilaya_code = null;
    });

    return jsonOk(serializeCart(getDb(), getOrCreateCart(customer.user.id)));
  }),

  http.delete('*/api/v1/cart', ({ request }) => {
    const customer = getCustomer(request);
    if (customer.error) return customer.error;
    updateDb((db) => {
      const cart = db.carts.find((candidate) => candidate.customer_id === customer.user.id);
      if (cart) {
        cart.items = [];
        cart.wilaya_code = null;
      }
    });
    return new HttpResponse(null, {
      status: 204,
      headers: { 'X-Request-ID': makeRequestId() },
    });
  }),
];

export const addressHandlers = [
  http.get('*/api/v1/addresses', ({ request }) => {
    const customer = getCustomer(request);
    if (customer.error) return customer.error;
    const items = getDb().addresses.filter((address) => address.customer_id === customer.user.id);
    return jsonOk(items.map(({ customer_id: _customerId, ...address }) => address));
  }),

  http.post('*/api/v1/addresses', async ({ request }) => {
    const customer = getCustomer(request);
    if (customer.error) return customer.error;

    let body: CreateAddressRequest;
    try {
      body = (await request.json()) as CreateAddressRequest;
    } catch {
      return jsonError(400, 'BAD_REQUEST', 'Invalid JSON body');
    }

    const label = body.label?.trim();
    const addressText = body.address?.trim();
    const phone = body.phone?.trim();
    if (
      !label ||
      !addressText ||
      !phone ||
      !Number.isInteger(body.wilaya_code) ||
      !getDb().wilayas.some((wilaya) => wilaya.code === body.wilaya_code)
    ) {
      return jsonError(422, 'VALIDATION_ERROR', 'Address fields are invalid');
    }

    const address = {
      id: crypto.randomUUID(),
      customer_id: customer.user.id,
      label,
      wilaya_code: body.wilaya_code,
      address: addressText,
      phone,
      is_default: Boolean(body.is_default),
      created_at: new Date().toISOString(),
    };

    updateDb((draft) => {
      if (address.is_default) {
        for (const existing of draft.addresses) {
          if (existing.customer_id === customer.user.id) existing.is_default = false;
        }
      }
      draft.addresses.push(address);
    });

    const { customer_id: _customerId, ...response } = address;
    return jsonOk(response, 201);
  }),
];

export function buildCartItem(
  db: ReturnType<typeof getDb>,
  productId: string,
  quantity: string,
  warehouseId: string,
  parentRdcId: string | null,
): CartItem | null {
  const productRecord = db.products.find((candidate) => candidate.id === productId);
  if (!productRecord) return null;
  const product = buildCatalogProduct(db, productRecord, warehouseId, parentRdcId);
  return {
    product,
    quantity,
    unit_price: product.base_price_dzd,
    effective_price_dzd: product.effective_price_dzd,
    line_total: new Decimal(product.effective_price_dzd).mul(quantity).toFixed(2),
    is_antigaspi: product.antigaspi_active,
    problem: null,
  };
}
