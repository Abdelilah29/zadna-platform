import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { AdminUsersPage } from '@/features/admin/AdminUsersPage';
import type { User, Warehouse } from '@/api/types';

const adminApi = vi.hoisted(() => ({
  createAdminUser: vi.fn(),
  getAdminUsers: vi.fn(),
  getAdminWarehouses: vi.fn(),
  updateAdminUser: vi.fn(),
}));

vi.mock('@/api/admin', () => adminApi);

const warehouse: Warehouse = {
  id: 'warehouse-1',
  code: 'LOC-ALG',
  name_fr: 'Entrepôt Alger',
  name_ar: 'مستودع الجزائر',
  type: 'LOCAL_WILAYA',
  region: 'NORTH',
  wilaya_code: 16,
  parent_rdc_id: null,
  address: 'Alger',
  latitude: '36.75',
  longitude: '3.05',
  is_active: true,
};

const user: User = {
  id: 'user-1',
  full_name: 'Nadia Staff',
  email: 'nadia.staff@demo.dz',
  phone: '0550000100',
  role: 'LOCAL_MGR',
  preferred_lang: 'fr',
  is_active: true,
  is_available: null,
  assigned_warehouse: {
    id: warehouse.id,
    code: warehouse.code,
    name_fr: warehouse.name_fr,
    type: warehouse.type,
  },
  supplier_profile: null,
  created_at: '2026-01-01T10:00:00.000Z',
  last_login_at: null,
};

afterEach(cleanup);

beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage('fr');
  adminApi.getAdminUsers.mockResolvedValue({
    items: [user],
    page: 1,
    page_size: 20,
    total: 1,
  });
  adminApi.getAdminWarehouses.mockResolvedValue([warehouse]);
  adminApi.updateAdminUser.mockResolvedValue(user);
});

describe('Admin users page', () => {
  it('applies the active-status filter to the users query', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AdminUsersPage />
      </QueryClientProvider>,
    );

    await screen.findByText('Nadia Staff');
    fireEvent.change(screen.getByRole('combobox', { name: 'Filtrer par statut' }), {
      target: { value: 'false' },
    });

    await waitFor(() =>
      expect(adminApi.getAdminUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ is_active: false }),
      ),
    );
  });

  it('edits a staff member’s name, phone, and assigned warehouse', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <AdminUsersPage />
      </QueryClientProvider>,
    );

    await screen.findByText('Nadia Staff');
    fireEvent.click(screen.getByRole('button', { name: 'Modifier' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByDisplayValue('Nadia Staff'), {
      target: { value: 'Nadia Updated' },
    });
    fireEvent.change(within(dialog).getByDisplayValue('0550000100'), {
      target: { value: '0550000200' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() =>
      expect(adminApi.updateAdminUser).toHaveBeenCalledWith('user-1', {
        full_name: 'Nadia Updated',
        phone: '0550000200',
        assigned_warehouse_id: warehouse.id,
      }),
    );
  });
});
