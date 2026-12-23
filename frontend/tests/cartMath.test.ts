import { describe, expect, it } from 'vitest';
import type { CartItem } from '@/api/types';
import { calculateCartAmounts } from '@/lib/cartMath';

const cartItem = (unitPrice: string, effectivePrice: string, quantity: string): CartItem => ({
  product: {
    id: 'product-1',
    sku: 'SKU-1',
    name_fr: 'Produit',
    name_ar: 'منتج',
    category: {
      id: 'category-1',
      slug: 'produce',
      name_fr: 'Fruits',
      name_ar: 'فواكه',
    },
    unit_type: 'WEIGHT_KG',
    qty_step: '0.100',
    min_order_qty: '0.100',
    base_price_dzd: unitPrice,
    effective_price_dzd: effectivePrice,
    antigaspi_active: effectivePrice !== unitPrice,
    antigaspi_discount_pct: '30.00',
    is_in_season: true,
    availability: 'IN_STOCK',
    stock_status: 'AVAILABLE',
    available_qty: '10.000',
    image_url: null,
    supplier: {
      id: 'supplier-1',
      farm_name_fr: 'Ferme',
      farm_name_ar: 'مزرعة',
      wilaya_code: 16,
    },
  },
  quantity,
  unit_price: unitPrice,
  effective_price_dzd: effectivePrice,
  line_total: '0.00',
  is_antigaspi: effectivePrice !== unitPrice,
  problem: null,
});

describe('cart amount calculations', () => {
  it('uses decimal arithmetic for fractional quantities and discounts', () => {
    expect(
      calculateCartAmounts(
        [cartItem('0.10', '0.07', '3'), cartItem('0.20', '0.20', '0.5')],
        '1.25',
      ),
    ).toEqual({
      subtotal_dzd: '0.40',
      discount_total_dzd: '0.09',
      delivery_fee_dzd: '1.25',
      total_dzd: '1.56',
    });
  });

  it('does not charge delivery for an empty cart', () => {
    expect(calculateCartAmounts([], '75.00')).toEqual({
      subtotal_dzd: '0.00',
      discount_total_dzd: '0.00',
      delivery_fee_dzd: '0.00',
      total_dzd: '0.00',
    });
  });
});
