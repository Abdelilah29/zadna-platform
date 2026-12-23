import Decimal from 'decimal.js';
import type { Cart, CartItem, Product } from '@/api/types';
import { buildCatalogProduct } from '@/mocks/handlers/catalog';
import { calculateCartAmounts } from '@/lib/cartMath';
import { getDb, updateDb } from '@/mocks/db';
import type { MockCartRecord, MockDb } from '@/mocks/seed';

export function getOrCreateCart(customerId: string): MockCartRecord {
  const existing = getDb().carts.find((cart) => cart.customer_id === customerId);
  if (existing) return existing;

  const created: MockCartRecord = {
    id: crypto.randomUUID(),
    customer_id: customerId,
    wilaya_code: null,
    items: [],
    subtotal_dzd: '0.00',
    discount_total_dzd: '0.00',
    delivery_fee_dzd: '0.00',
    total_dzd: '0.00',
  };
  updateDb((db) => db.carts.push(created));
  return created;
}

function productForCart(db: MockDb, productId: string, wilayaCode: number): Product | null {
  const record = db.products.find((product) => product.id === productId);
  if (!record) return null;

  const warehouse = db.warehouses.find(
    (candidate) =>
      candidate.type === 'LOCAL_WILAYA' &&
      candidate.wilaya_code === wilayaCode &&
      candidate.is_active,
  );
  return buildCatalogProduct(db, record, warehouse?.id ?? '', warehouse?.parent_rdc_id ?? null);
}

export function serializeCart(db: MockDb, cart: MockCartRecord): Cart {
  const wilayaCode = cart.wilaya_code;
  const items: CartItem[] = cart.items.flatMap((line) => {
    if (wilayaCode === null) return [];
    const product = productForCart(db, line.product.id, wilayaCode) ?? line.product;
    const quantity = new Decimal(line.quantity);
    const available = new Decimal(product.available_qty);
    const problem =
      product.availability !== 'IN_STOCK'
        ? 'UNAVAILABLE'
        : quantity.gt(available)
          ? 'INSUFFICIENT_STOCK'
          : null;

    return [
      {
        product,
        quantity: line.quantity,
        unit_price: product.base_price_dzd,
        effective_price_dzd: product.effective_price_dzd,
        line_total: new Decimal(product.effective_price_dzd).mul(quantity).toFixed(2),
        is_antigaspi: product.antigaspi_active,
        problem,
      },
    ];
  });
  const amounts = calculateCartAmounts(items, db.settings.delivery_fee_dzd.toFixed(2));

  return {
    id: cart.id,
    wilaya_code: items.length ? wilayaCode : null,
    items,
    ...amounts,
  };
}
