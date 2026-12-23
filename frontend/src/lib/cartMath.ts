import Decimal from 'decimal.js';
import type { CartItem } from '@/api/types';

export interface CartAmounts {
  subtotal_dzd: string;
  discount_total_dzd: string;
  delivery_fee_dzd: string;
  total_dzd: string;
}

export function calculateCartAmounts(items: CartItem[], deliveryFeeDzd: string): CartAmounts {
  const subtotal = items.reduce(
    (sum, item) => sum.plus(new Decimal(item.unit_price).mul(item.quantity)),
    new Decimal(0),
  );
  const discountedTotal = items.reduce(
    (sum, item) => sum.plus(new Decimal(item.effective_price_dzd).mul(item.quantity)),
    new Decimal(0),
  );
  const discount = subtotal.minus(discountedTotal);
  const fee = items.length > 0 ? new Decimal(deliveryFeeDzd) : new Decimal(0);

  return {
    subtotal_dzd: subtotal.toFixed(2),
    discount_total_dzd: discount.toFixed(2),
    delivery_fee_dzd: fee.toFixed(2),
    total_dzd: discountedTotal.plus(fee).toFixed(2),
  };
}
