import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { AdminSuppliersPage } from '@/features/admin/AdminSuppliersPage';
import type { User } from '@/api/types';

const adminApi = vi.hoisted(() => ({
  getAdminUsers: vi.fn(),
  verifySupplier: vi.fn(),
}));

vi.mock('@/api/admin', () => adminApi);

const supplier = (index: number): User => ({
  id: `supplier-${index}`,
  full_name: `Supplier ${index}`,
  email: `supplier${index}@demo.dz`,
  phone: `0550000${String(index).padStart(3, '0')}`,
  role: 'SUPPLIER',
  preferred_lang: 'fr',
  is_active: true,
  is_available: null,
  assigned_warehouse: null,
  supplier_profile: {
    farm_name_fr: `Ferme ${index}`,
    farm_name_ar: `مزرعة ${index}`,
    wilaya_code: 16,
    address: 'Alger',
    description_fr: '',
    description_ar: '',
    logo_url: null,
    is_verified: false,
  },
  created_at: '2026-01-01T10:00:00.000Z',
  last_login_at: null,
});

afterEach(cleanup);

beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage('fr');
  adminApi.getAdminUsers.mockImplementation(
    ({ page, page_size }: { page: number; page_size: number }) => {
      const allSuppliers = Array.from({ length: 21 }, (_, index) => supplier(index + 1));
      const start = (page - 1) * page_size;
      return Promise.resolve({
        items: allSuppliers.slice(start, start + page_size),
        page,
        page_size,
        total: allSuppliers.length,
      });
    },
  );
});

describe('Admin supplier verification page', () => {
  it('paginates supplier profiles beyond the first page', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AdminSuppliersPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Ferme 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));

    await waitFor(() =>
      expect(adminApi.getAdminUsers).toHaveBeenLastCalledWith({
        role: 'SUPPLIER',
        page: 2,
        page_size: 20,
      }),
    );
    expect(await screen.findByText('Ferme 21')).toBeInTheDocument();
  });
});
