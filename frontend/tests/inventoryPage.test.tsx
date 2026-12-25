import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { WarehouseAlertsPage } from '@/features/warehouse/WarehouseAlertsPage';

const inventoryApi = vi.hoisted(() => ({ getAlerts: vi.fn() }));
const adminApi = vi.hoisted(() => ({ getAdminWarehouses: vi.fn() }));

vi.mock('@/api/inventory', () => inventoryApi);
vi.mock('@/api/admin', () => adminApi);

afterEach(cleanup);

beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage('fr');
  adminApi.getAdminWarehouses.mockResolvedValue([
    { id: 'warehouse-1', code: 'RDC-N', name_fr: 'RDC Nord' },
  ]);
  inventoryApi.getAlerts.mockResolvedValue({
    items: [],
    page: 1,
    page_size: 20,
    total: 0,
  });
});

function renderAlertsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <WarehouseAlertsPage showWarehouseFilter />
    </QueryClientProvider>,
  );
}

describe('Global alerts page', () => {
  it('offers warehouse selection and filters alerts by resolution state', async () => {
    renderAlertsPage();
    await waitFor(() => expect(inventoryApi.getAlerts).toHaveBeenCalled());

    expect(await screen.findByRole('option', { name: 'RDC-N — RDC Nord' })).toBeInTheDocument();
    const warehouseSelect = screen.getByRole('combobox', { name: 'Entrepôt' });
    fireEvent.change(warehouseSelect, { target: { value: 'warehouse-1' } });
    await waitFor(() => expect(warehouseSelect).toHaveValue('warehouse-1'));
    await waitFor(() =>
      expect(inventoryApi.getAlerts).toHaveBeenLastCalledWith(
        expect.objectContaining({ warehouse_id: 'warehouse-1', is_resolved: false }),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Résolues' }));
    await waitFor(() =>
      expect(inventoryApi.getAlerts).toHaveBeenLastCalledWith(
        expect.objectContaining({ warehouse_id: 'warehouse-1', is_resolved: true }),
      ),
    );
  });

  it('requests the next server page when pagination is used', async () => {
    inventoryApi.getAlerts.mockResolvedValue({
      items: [],
      page: 1,
      page_size: 20,
      total: 21,
    });
    renderAlertsPage();

    await screen.findByRole('button', { name: 'Next page' });
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() =>
      expect(inventoryApi.getAlerts).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2, page_size: 20 }),
      ),
    );
  });
});
