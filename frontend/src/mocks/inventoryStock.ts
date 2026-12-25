import Decimal from 'decimal.js';
import type { SupplierProduct, Warehouse } from '@/api/types';
import type { MockDb, MockInventoryRecord } from '@/mocks/seed';

export function getOrCreateInventory(
  db: MockDb,
  warehouse: Warehouse,
  product: SupplierProduct,
): MockInventoryRecord {
  const existing = db.inventories.find(
    (row) => row.warehouse_id === warehouse.id && row.product_id === product.id,
  );
  if (existing) return existing;

  const row: MockInventoryRecord = {
    id: crypto.randomUUID(),
    warehouse_id: warehouse.id,
    warehouse: { id: warehouse.id, code: warehouse.code, name_fr: warehouse.name_fr },
    product_id: product.id,
    product: {
      id: product.id,
      sku: product.sku,
      name_fr: product.name_fr,
      unit_type: product.unit_type,
    },
    available_qty: '0',
    reserved_qty: '0',
    incoming_qty: '0',
    min_threshold: product.antigaspi_stock_threshold,
    reorder_qty: product.min_order_qty,
    harvested_at: null,
    status: 'OUT_OF_STOCK',
    antigaspi_active: false,
    updated_at: new Date().toISOString(),
  };
  db.inventories.push(row);
  return row;
}

export function applyInventoryStockDelta(
  db: MockDb,
  row: MockInventoryRecord,
  availableDelta: Decimal,
  incomingDelta: Decimal,
): boolean {
  const nextAvailable = new Decimal(row.available_qty).plus(availableDelta);
  const nextIncoming = new Decimal(row.incoming_qty).plus(incomingDelta);
  if (
    !nextAvailable.isFinite() ||
    nextAvailable.lt(0) ||
    !nextIncoming.isFinite() ||
    nextIncoming.lt(0)
  ) {
    return false;
  }

  const precision = row.product.unit_type === 'UNIT' ? 0 : 3;
  row.available_qty = nextAvailable.toFixed(precision);
  row.incoming_qty = nextIncoming.toFixed(precision);
  row.status = nextAvailable.lte(0)
    ? 'OUT_OF_STOCK'
    : nextAvailable.lte(new Decimal(row.min_threshold))
      ? 'LOW_STOCK'
      : 'AVAILABLE';
  row.updated_at = new Date().toISOString();

  const openAlerts = db.alerts.filter(
    (alert) =>
      alert.warehouse_id === row.warehouse_id &&
      alert.product.id === row.product_id &&
      !alert.is_resolved &&
      (alert.alert_type === 'LOW_STOCK' || alert.alert_type === 'OUT_OF_STOCK'),
  );
  if (row.status === 'AVAILABLE') {
    const resolvedAt = new Date().toISOString();
    for (const alert of openAlerts) {
      alert.is_resolved = true;
      alert.resolved_at = resolvedAt;
    }
  } else {
    const alertType = row.status;
    const message = `${row.product.name_fr}: ${row.available_qty} restants (seuil ${row.min_threshold})`;
    if (openAlerts.length > 0) {
      for (const alert of openAlerts) {
        alert.alert_type = alertType;
        alert.message = message;
      }
    } else {
      db.alerts.push({
        id: crypto.randomUUID(),
        warehouse_id: row.warehouse_id,
        product: { id: row.product_id, name_fr: row.product.name_fr },
        alert_type: alertType,
        message,
        is_resolved: false,
        created_at: new Date().toISOString(),
        resolved_at: null,
      });
    }
  }

  return true;
}
