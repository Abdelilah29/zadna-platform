import { describe, expect, it } from 'vitest';
import { formatQuantity, stepQuantity, validateQuantity } from '@/lib/quantity';

describe('quantity helpers', () => {
  it('validates UNIT integers and rejects fractional quantities', () => {
    expect(
      validateQuantity('2', {
        unitType: 'UNIT',
        qtyStep: '1',
        minOrderQty: '1',
        maxQty: '10',
      }),
    ).toBe(true);

    expect(
      validateQuantity('1.5', {
        unitType: 'UNIT',
        qtyStep: '1',
        minOrderQty: '1',
        maxQty: '10',
      }),
    ).toBe(false);
  });

  it('validates WEIGHT_KG with qty_step and min_order_qty', () => {
    expect(
      validateQuantity('0.750', {
        unitType: 'WEIGHT_KG',
        qtyStep: '0.250',
        minOrderQty: '0.500',
        maxQty: '5.000',
      }),
    ).toBe(true);

    expect(
      validateQuantity('0.300', {
        unitType: 'WEIGHT_KG',
        qtyStep: '0.250',
        minOrderQty: '0.500',
        maxQty: '5.000',
      }),
    ).toBe(false);
  });

  it('steps quantities within min and max bounds', () => {
    expect(
      stepQuantity('0.500', 1, {
        unitType: 'WEIGHT_KG',
        qtyStep: '0.250',
        minOrderQty: '0.500',
        maxQty: '1.000',
      }),
    ).toBe('0.750');

    expect(
      stepQuantity('0.500', -1, {
        unitType: 'WEIGHT_KG',
        qtyStep: '0.250',
        minOrderQty: '0.500',
        maxQty: '1.000',
      }),
    ).toBe('0.500');

    expect(formatQuantity('1.500', 'WEIGHT_KG')).toBe('1.5');
    expect(formatQuantity('3.000', 'UNIT')).toBe('3');
  });
});
