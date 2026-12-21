export const queryKeys = {
  health: ['health'] as const,
  me: ['auth', 'me'] as const,
  wilayas: ['wilayas'] as const,
  categories: ['categories'] as const,
  catalog: (params: Record<string, unknown>) => ['catalog', params] as const,
  product: (id: string, wilaya: number) => ['catalog', 'detail', id, wilaya] as const,
  alternatives: (id: string, wilaya: number) => ['catalog', 'alternatives', id, wilaya] as const,
  cart: ['cart'] as const,
  orders: (params?: Record<string, unknown>) => ['orders', 'my', params ?? {}] as const,
  order: (id: string) => ['orders', 'detail', id] as const,
  addresses: ['addresses'] as const,
  notifications: (unreadOnly?: boolean) => ['notifications', { unreadOnly }] as const,
  supplierDashboard: ['supplier', 'dashboard'] as const,
  supplierProducts: (params?: Record<string, unknown>) =>
    ['supplier', 'products', params ?? {}] as const,
  supplierSubOrders: (params?: Record<string, unknown>) =>
    ['supplier', 'sub-orders', params ?? {}] as const,
  supplierSupplyRequests: (params?: Record<string, unknown>) =>
    ['supplier', 'supply-requests', params ?? {}] as const,
  warehouseOrders: (params?: Record<string, unknown>) =>
    ['warehouse', 'orders', params ?? {}] as const,
  warehouseAgents: ['warehouse', 'agents'] as const,
  warehouseInventory: (params?: Record<string, unknown>) =>
    ['warehouse', 'inventory', params ?? {}] as const,
  alerts: (params?: Record<string, unknown>) => ['alerts', params ?? {}] as const,
  rdcSupplies: (params?: Record<string, unknown>) => ['rdc', 'supplies', params ?? {}] as const,
  transfers: (params?: Record<string, unknown>) => ['transfers', params ?? {}] as const,
  deliveriesAssigned: ['deliveries', 'assigned'] as const,
  deliveriesSummary: ['deliveries', 'summary'] as const,
  adminUsers: (params?: Record<string, unknown>) => ['admin', 'users', params ?? {}] as const,
  adminProducts: (params?: Record<string, unknown>) => ['admin', 'products', params ?? {}] as const,
  adminCategories: ['admin', 'categories'] as const,
  adminWilayas: ['admin', 'wilayas'] as const,
  adminWarehouses: (params?: Record<string, unknown>) =>
    ['admin', 'warehouses', params ?? {}] as const,
  adminSettings: ['admin', 'settings'] as const,
  adminAnalytics: (params?: Record<string, unknown>) =>
    ['admin', 'analytics', params ?? {}] as const,
};
