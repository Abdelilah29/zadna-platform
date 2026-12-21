import Decimal from 'decimal.js';
import type { UnitType } from '@/api/types';

export function formatQuantity(qty: string, unitType: UnitType): string {
  const dec = new Decimal(qty);
  if (unitType === 'UNIT') {
    return dec.toFixed(0);
  }
  return dec.toDecimalPlaces(3).toString();
}

export function stepQuantity(
  current: string,
  direction: 1 | -1,
  params: { unitType: UnitType; qtyStep: string; minOrderQty: string; maxQty: string },
): string {
  const cur = new Decimal(current);
  const step = new Decimal(params.qtyStep);
  const min = new Decimal(params.minOrderQty);
  const max = new Decimal(params.maxQty);

  const next = direction === 1 ? cur.plus(step) : cur.minus(step);
  if (next.lt(min)) return formatByUnit(min, params.unitType);
  if (max.gt(0) && next.gt(max)) return formatByUnit(max, params.unitType);
  return formatByUnit(next, params.unitType);
}

export function validateQuantity(
  qty: string,
  params: { unitType: UnitType; qtyStep: string; minOrderQty: string; maxQty?: string },
): boolean {
  try {
    const val = new Decimal(qty);
    const step = new Decimal(params.qtyStep);
    const min = new Decimal(params.minOrderQty);

    if (val.lte(0) || step.lte(0)) return false;
    if (params.unitType === 'UNIT' && !val.isInteger()) return false;
    if (val.lt(min)) return false;
    if (params.maxQty !== undefined && val.gt(new Decimal(params.maxQty))) return false;

    return val.mod(step).isZero();
  } catch {
    return false;
  }
}

function formatByUnit(val: Decimal, unitType: UnitType): string {
  return unitType === 'UNIT' ? val.toFixed(0) : val.toFixed(3);
}
