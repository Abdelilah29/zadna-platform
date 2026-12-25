import { isModuleMocked } from '@/lib/env';
import { authHandlers } from '@/mocks/handlers/auth';
import { catalogHandlers } from '@/mocks/handlers/catalog';
import { referenceHandlers } from '@/mocks/handlers/reference';
import { addressHandlers, cartHandlers } from '@/mocks/handlers/cart';
import { orderHandlers } from '@/mocks/handlers/orders';
import { supplierHandlers } from '@/mocks/handlers/supplier';
import { warehouseHandlers } from '@/mocks/handlers/warehouse';
import { adminHandlers } from '@/mocks/handlers/admin';
import { inventoryHandlers } from '@/mocks/handlers/inventory';
import { logisticsHandlers } from '@/mocks/handlers/logistics';
import { deliveryHandlers, notificationHandlers } from '@/mocks/handlers/delivery';
import { governanceHandlers } from '@/mocks/handlers/governance';

export function buildMockHandlers() {
  return [
    ...(isModuleMocked('auth') ? authHandlers : []),
    ...(isModuleMocked('reference') ? referenceHandlers : []),
    ...(isModuleMocked('catalog') ? catalogHandlers : []),
    ...(isModuleMocked('cart') ? cartHandlers : []),
    ...(isModuleMocked('orders') ? orderHandlers : []),
    ...(isModuleMocked('addresses') ? addressHandlers : []),
    ...(isModuleMocked('suppliers') ? supplierHandlers : []),
    ...(isModuleMocked('warehouse') ? warehouseHandlers : []),
    ...(isModuleMocked('admin') ? adminHandlers : []),
    ...(isModuleMocked('inventory') ? inventoryHandlers : []),
    ...(isModuleMocked('logistics') ? logisticsHandlers : []),
    ...(isModuleMocked('delivery') ? deliveryHandlers : []),
    ...(isModuleMocked('notifications') ? notificationHandlers : []),
    ...(isModuleMocked('governance') ? governanceHandlers : []),
  ];
}
