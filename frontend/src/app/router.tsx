import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { P0FoundationPage } from '@/app/App';
import { RoleGuard } from '@/app/RoleGuard';
import { registerUnauthorizedHandler } from '@/api/http';
import { hasFeature } from '@/lib/env';

const StorefrontLayout = lazy(() =>
  import('@/features/storefront/StorefrontLayout').then((m) => ({ default: m.StorefrontLayout })),
);
const HomePage = lazy(() =>
  import('@/features/storefront/HomePage').then((m) => ({ default: m.HomePage })),
);
const CatalogPage = lazy(() =>
  import('@/features/storefront/CatalogPage').then((m) => ({ default: m.CatalogPage })),
);
const ProductDetailPage = lazy(() =>
  import('@/features/storefront/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })),
);
const CheckoutPage = lazy(() =>
  import('@/features/storefront/CheckoutPage').then((m) => ({ default: m.CheckoutPage })),
);
const OrderConfirmationPage = lazy(() =>
  import('@/features/storefront/OrderConfirmationPage').then((m) => ({
    default: m.OrderConfirmationPage,
  })),
);
const OrdersPage = lazy(() =>
  import('@/features/storefront/OrdersPage').then((m) => ({ default: m.OrdersPage })),
);
const OrderDetailPage = lazy(() =>
  import('@/features/storefront/OrderDetailPage').then((m) => ({ default: m.OrderDetailPage })),
);
const LoginPage = lazy(() =>
  import('@/features/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import('@/features/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const SupplierLayout = lazy(() =>
  import('@/features/supplier/SupplierLayout').then((m) => ({ default: m.SupplierLayout })),
);
const SupplierDashboardPage = lazy(() =>
  import('@/features/supplier/SupplierDashboardPage').then((m) => ({
    default: m.SupplierDashboardPage,
  })),
);
const SupplierProductsPage = lazy(() =>
  import('@/features/supplier/SupplierProductsPage').then((m) => ({
    default: m.SupplierProductsPage,
  })),
);
const SupplierSubOrdersPage = lazy(() =>
  import('@/features/supplier/SupplierSubOrdersPage').then((m) => ({
    default: m.SupplierSubOrdersPage,
  })),
);
const SupplierSupplyRequestsPage = lazy(() =>
  import('@/features/supplier/SupplierSupplyRequestsPage').then((m) => ({
    default: m.SupplierSupplyRequestsPage,
  })),
);
const SupplierProfilePage = lazy(() =>
  import('@/features/supplier/SupplierProfilePage').then((m) => ({
    default: m.SupplierProfilePage,
  })),
);
const WarehouseLayout = lazy(() =>
  import('@/features/warehouse/WarehouseLayout').then((m) => ({ default: m.WarehouseLayout })),
);
const WarehouseDashboardPage = lazy(() =>
  import('@/features/warehouse/WarehouseDashboardPage').then((m) => ({
    default: m.WarehouseDashboardPage,
  })),
);
const WarehouseOrdersPage = lazy(() =>
  import('@/features/warehouse/WarehouseOrdersPage').then((m) => ({
    default: m.WarehouseOrdersPage,
  })),
);
const WarehouseInventoryPage = lazy(() =>
  import('@/features/warehouse/WarehouseInventoryPage').then((m) => ({
    default: m.WarehouseInventoryPage,
  })),
);
const WarehouseAlertsPage = lazy(() =>
  import('@/features/warehouse/WarehouseAlertsPage').then((m) => ({
    default: m.WarehouseAlertsPage,
  })),
);
const WarehouseTransfersPage = lazy(() =>
  import('@/features/warehouse/WarehouseTransfersPage').then((m) => ({
    default: m.WarehouseTransfersPage,
  })),
);
const RdcLayout = lazy(() =>
  import('@/features/rdc/RdcLayout').then((m) => ({ default: m.RdcLayout })),
);
const RdcSuppliesPage = lazy(() =>
  import('@/features/rdc/RdcSuppliesPage').then((m) => ({ default: m.RdcSuppliesPage })),
);
const RdcTransfersPage = lazy(() =>
  import('@/features/rdc/RdcTransfersPage').then((m) => ({ default: m.RdcTransfersPage })),
);
const DeliveryLayout = lazy(() =>
  import('@/features/delivery/DeliveryLayout').then((m) => ({ default: m.DeliveryLayout })),
);
const DeliveryHomePage = lazy(() =>
  import('@/features/delivery/DeliveryHomePage').then((m) => ({ default: m.DeliveryHomePage })),
);
const DeliveryProfilePage = lazy(() =>
  import('@/features/delivery/DeliveryProfilePage').then((m) => ({
    default: m.DeliveryProfilePage,
  })),
);
const AdminLayout = lazy(() =>
  import('@/features/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })),
);
const AdminUsersPage = lazy(() =>
  import('@/features/admin/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage })),
);
const AdminSuppliersPage = lazy(() =>
  import('@/features/admin/AdminSuppliersPage').then((m) => ({ default: m.AdminSuppliersPage })),
);
const AdminCatalogPage = lazy(() =>
  import('@/features/admin/AdminCatalogPage').then((m) => ({ default: m.AdminCatalogPage })),
);
const AdminWarehousesPage = lazy(() =>
  import('@/features/admin/AdminWarehousesPage').then((m) => ({ default: m.AdminWarehousesPage })),
);
const AdminSeasonalImportPage = lazy(() =>
  import('@/features/admin/AdminSeasonalImportPage').then((m) => ({
    default: m.AdminSeasonalImportPage,
  })),
);
const AdminInventoryPage = lazy(() =>
  import('@/features/admin/AdminInventoryPage').then((m) => ({
    default: m.AdminInventoryPage,
  })),
);
const AdminAnalyticsPage = lazy(() =>
  import('@/features/admin/AdminAnalyticsPage').then((m) => ({
    default: m.AdminAnalyticsPage,
  })),
);
const AdminSettingsPage = lazy(() =>
  import('@/features/admin/AdminSettingsPage').then((m) => ({
    default: m.AdminSettingsPage,
  })),
);
const ComponentsShowcasePage = lazy(() =>
  import('@/features/dev/ComponentsShowcasePage').then((m) => ({
    default: m.ComponentsShowcasePage,
  })),
);

function withSuspense(node: JSX.Element) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-cream p-8">
          <div className="zadna-skeleton h-10 w-64 rounded-btn" />
        </div>
      }
    >
      {node}
    </Suspense>
  );
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: withSuspense(<StorefrontLayout />),
    children: [
      {
        index: true,
        element: withSuspense(<HomePage />),
      },
      { path: 'produits', element: withSuspense(<CatalogPage />) },
      { path: 'produit/:id', element: withSuspense(<ProductDetailPage />) },
      { path: 'checkout', element: withSuspense(<CheckoutPage />) },
      {
        path: 'commande/:orderId/confirmation',
        element: withSuspense(<OrderConfirmationPage />),
      },
      { path: 'commandes', element: withSuspense(<OrdersPage />) },
      { path: 'commandes/:orderId', element: withSuspense(<OrderDetailPage />) },
    ],
  },
  { path: '/dev/foundation', element: <P0FoundationPage /> },
  { path: '/login', element: withSuspense(<LoginPage />) },
  { path: '/register', element: withSuspense(<RegisterPage />) },
  {
    path: '/supplier',
    element: <RoleGuard allowedRoles={['SUPPLIER']}>{withSuspense(<SupplierLayout />)}</RoleGuard>,
    children: [
      { index: true, element: withSuspense(<SupplierDashboardPage />) },
      { path: 'products', element: withSuspense(<SupplierProductsPage />) },
      { path: 'sub-orders', element: withSuspense(<SupplierSubOrdersPage />) },
      ...(hasFeature('s13b')
        ? [{ path: 'supplies', element: withSuspense(<SupplierSupplyRequestsPage />) }]
        : []),
      { path: 'profile', element: withSuspense(<SupplierProfilePage />) },
    ],
  },
  {
    path: '/warehouse',
    element: (
      <RoleGuard allowedRoles={['LOCAL_MGR']}>{withSuspense(<WarehouseLayout />)}</RoleGuard>
    ),
    children: [
      { index: true, element: withSuspense(<WarehouseDashboardPage />) },
      { path: 'orders', element: withSuspense(<WarehouseOrdersPage />) },
      ...(hasFeature('s13a')
        ? [
            { path: 'inventory', element: withSuspense(<WarehouseInventoryPage />) },
            { path: 'alerts', element: withSuspense(<WarehouseAlertsPage />) },
          ]
        : []),
      ...(hasFeature('s13b')
        ? [{ path: 'transfers', element: withSuspense(<WarehouseTransfersPage />) }]
        : []),
    ],
  },
  ...(hasFeature('s13a') || hasFeature('s13b')
    ? [
        {
          path: '/rdc',
          element: (
            <RoleGuard allowedRoles={['REGIONAL_MGR']}>{withSuspense(<RdcLayout />)}</RoleGuard>
          ),
          children: [
            ...(hasFeature('s13b')
              ? [
                  { index: true, element: withSuspense(<RdcSuppliesPage />) },
                  { path: 'transfers', element: withSuspense(<RdcTransfersPage />) },
                ]
              : hasFeature('s13a')
                ? [{ index: true, element: <Navigate to="/rdc/inventory" replace /> }]
                : []),
            ...(hasFeature('s13a')
              ? [
                  { path: 'inventory', element: withSuspense(<WarehouseInventoryPage />) },
                  {
                    path: 'alerts',
                    element: withSuspense(<WarehouseAlertsPage showWarehouseFilter={false} />),
                  },
                ]
              : []),
          ],
        },
      ]
    : []),
  {
    path: '/delivery',
    element: (
      <RoleGuard allowedRoles={['DELIVERY_AGENT']}>{withSuspense(<DeliveryLayout />)}</RoleGuard>
    ),
    children: [
      { index: true, element: withSuspense(<DeliveryHomePage />) },
      { path: 'profile', element: withSuspense(<DeliveryProfilePage />) },
    ],
  },
  {
    path: '/admin',
    element: <RoleGuard allowedRoles={['ADMIN']}>{withSuspense(<AdminLayout />)}</RoleGuard>,
    children: [
      { index: true, element: withSuspense(<AdminUsersPage />) },
      { path: 'suppliers', element: withSuspense(<AdminSuppliersPage />) },
      { path: 'catalog', element: withSuspense(<AdminCatalogPage />) },
      { path: 'warehouses', element: withSuspense(<AdminWarehousesPage />) },
      { path: 'seasonal-import', element: withSuspense(<AdminSeasonalImportPage />) },
      ...(hasFeature('s13a')
        ? [
            { path: 'inventory', element: withSuspense(<AdminInventoryPage />) },
            {
              path: 'alerts',
              element: withSuspense(<WarehouseAlertsPage showWarehouseFilter />),
            },
          ]
        : []),
      ...(hasFeature('s13d')
        ? [
            { path: 'analytics', element: withSuspense(<AdminAnalyticsPage />) },
            { path: 'settings', element: withSuspense(<AdminSettingsPage />) },
          ]
        : []),
    ],
  },
  { path: '/dev/components', element: withSuspense(<ComponentsShowcasePage />) },
]);

registerUnauthorizedHandler(() => {
  if (window.location.pathname !== '/login') {
    void router.navigate('/login', { replace: true });
  }
});
