import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { P0FoundationPage } from '@/app/App';
import { RoleGuard } from '@/app/RoleGuard';
import { registerUnauthorizedHandler } from '@/api/http';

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
const RdcStub = lazy(() =>
  import('@/features/rdc/StubPage').then((m) => ({ default: m.StubPage })),
);
const DeliveryStub = lazy(() =>
  import('@/features/delivery/StubPage').then((m) => ({ default: m.StubPage })),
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
      { path: 'inventory', element: withSuspense(<WarehouseInventoryPage />) },
      { path: 'alerts', element: withSuspense(<WarehouseAlertsPage />) },
    ],
  },
  {
    path: '/rdc/*',
    element: <RoleGuard allowedRoles={['REGIONAL_MGR']}>{withSuspense(<RdcStub />)}</RoleGuard>,
  },
  {
    path: '/delivery/*',
    element: (
      <RoleGuard allowedRoles={['DELIVERY_AGENT']}>{withSuspense(<DeliveryStub />)}</RoleGuard>
    ),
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
      { path: 'inventory', element: withSuspense(<AdminInventoryPage />) },
    ],
  },
  { path: '/dev/components', element: withSuspense(<ComponentsShowcasePage />) },
]);

registerUnauthorizedHandler(() => {
  if (window.location.pathname !== '/login') {
    void router.navigate('/login', { replace: true });
  }
});
