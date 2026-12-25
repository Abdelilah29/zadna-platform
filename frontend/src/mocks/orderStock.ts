import Decimal from 'decimal.js';
import type { UnitType } from '@/api/types';
import type { MockDb, MockOrderRecord, MockSubOrderRecord } from '@/mocks/seed';

export interface ReservedOrderStockAdjustment {
  inventoryId: string;
  productId: string;
  quantity: string;
  unitType: UnitType;
}

export type ReservedOrderStockPlan =
  | { adjustments: ReservedOrderStockAdjustment[]; conflictProductId: null }
  | { adjustments: null; conflictProductId: string };

export function quantityString(quantity: Decimal, unitType: UnitType): string {
  return unitType === 'UNIT' ? quantity.toFixed(0) : quantity.toFixed(3);
}

export function updateInventoryStatus(inventory: MockDb['inventories'][number]) {
  const available = new Decimal(inventory.available_qty);
  const threshold = new Decimal(inventory.min_threshold);
  inventory.status = available.lte(0)
    ? 'OUT_OF_STOCK'
    : available.lte(threshold)
      ? 'LOW_STOCK'
      : 'AVAILABLE';
}

export function planReservedOrderStock(
  db: MockDb,
  order: Pick<MockOrderRecord, 'local_warehouse_id'>,
  subOrders: MockSubOrderRecord[],
): ReservedOrderStockPlan {
  const aggregated = new Map<
    string,
    { inventoryId: string; productId: string; quantity: Decimal; unitType: UnitType }
  >();

  for (const subOrder of subOrders) {
    for (const item of subOrder.items) {
      const inventory = db.inventories.find(
        (candidate) =>
          candidate.warehouse_id === order.local_warehouse_id &&
          candidate.product_id === item.product_id,
      );
      if (!inventory) return { adjustments: null, conflictProductId: item.product_id };

      const existing = aggregated.get(inventory.id);
      if (existing) {
        existing.quantity = existing.quantity.plus(item.quantity);
      } else {
        aggregated.set(inventory.id, {
          inventoryId: inventory.id,
          productId: item.product_id,
          quantity: new Decimal(item.quantity),
          unitType: item.unit_type,
        });
      }
    }
  }

  const adjustments: ReservedOrderStockAdjustment[] = [];
  for (const adjustment of aggregated.values()) {
    const inventory = db.inventories.find((candidate) => candidate.id === adjustment.inventoryId);
    if (!inventory || new Decimal(inventory.reserved_qty).lt(adjustment.quantity)) {
      return { adjustments: null, conflictProductId: adjustment.productId };
    }
    adjustments.push({
      ...adjustment,
      quantity: adjustment.quantity.toString(),
    });
  }

  return { adjustments, conflictProductId: null };
}

export function applyReservedOrderStockMovement(
  db: MockDb,
  adjustments: ReservedOrderStockAdjustment[],
  releaseToAvailable: boolean,
) {
  for (const adjustment of adjustments) {
    const inventory = db.inventories.find((candidate) => candidate.id === adjustment.inventoryId);
    if (!inventory) throw new Error(`Inventory row missing for product ${adjustment.productId}`);

    const quantity = new Decimal(adjustment.quantity);
    const reserved = new Decimal(inventory.reserved_qty);
    if (reserved.lt(quantity)) {
      throw new Error(`Reserved inventory is insufficient for product ${adjustment.productId}`);
    }
    if (releaseToAvailable) {
      inventory.available_qty = quantityString(
        new Decimal(inventory.available_qty).plus(quantity),
        adjustment.unitType,
      );
    }
    inventory.reserved_qty = quantityString(reserved.minus(quantity), adjustment.unitType);
    updateInventoryStatus(inventory);
  }
}
