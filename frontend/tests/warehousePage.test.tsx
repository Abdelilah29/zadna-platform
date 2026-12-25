import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { WarehouseOrdersPage } from '@/features/warehouse/WarehouseOrdersPage';
import type { WarehouseOrder } from '@/api/types';

const warehouseApi = vi.hoisted(() => ({
  getWarehouseOrders: vi.fn(),
  getWarehouseAgents: vi.fn(),
  assignOrderAgent: vi.fn(),
}));
const orderApi = vi.hoisted(() => ({
  transitionSubOrder: vi.fn(),
}));

vi.mock('@/api/warehouse', () => warehouseApi);
vi.mock('@/api/orders', () => orderApi);

const warehouseOrder: WarehouseOrder = {
  id: 'order-1',
  order_number: 'ZDN-000001',
  status: 'PREPARING',
  customer: { full_name: 'Client Test', phone: '0550123456' },
  delivery_address: 'Alger Centre',
  total_dzd: '240.00',
  delivery_agent: null,
  sub_orders: [
    {
      id: 'sub-order-1',
      sub_order_number: 'ZDN-000001-1',
      supplier: { id: 'supplier-1', farm_name_fr: 'Ferme Test' },
      status: 'PREPARING',
      subtotal_dzd: '240.00',
      discount_total_dzd: '0.00',
      total_dzd: '240.00',
      confirmed_at: null,
      ready_at: null,
      delivered_at: null,
      rejection_reason: null,
      allowed_transitions: ['READY'],
      items: [
        {
          product_id: 'product-1',
          product_name_fr: 'Tomates de test',
          unit_type: 'WEIGHT_KG',
          quantity: '2.000',
          unit_price: '120.00',
          discount_pct: '0.00',
          discount_applied: '0.00',
          line_total: '240.00',
          is_antigaspi: false,
        },
      ],
    },
  ],
};

afterEach(() => {
  cleanup();
});

beforeEach(async () => {
  await i18n.changeLanguage('fr');
  warehouseApi.getWarehouseOrders.mockResolvedValue({
    items: [warehouseOrder],
    page: 1,
    page_size: 50,
    total: 1,
  });
  warehouseApi.getWarehouseAgents.mockResolvedValue([]);
  orderApi.transitionSubOrder.mockReset();
});

describe('Warehouse order preparation UI', () => {
  it('requires every checklist item before marking a sub-order ready', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <WarehouseOrdersPage />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByText('ZDN-000001-1')).toBeInTheDocument());
    fireEvent.click(screen.getByText('ZDN-000001-1'));

    const markReadyButton = await screen.findByRole('button', { name: 'Marquer prête' });
    expect(markReadyButton).toBeDisabled();
    expect(screen.getByText(/Cochez tous les articles/)).toBeInTheDocument();

    const checklistItem = screen.getByRole('button', { name: /Tomates de test/ });
    fireEvent.click(checklistItem);

    expect(checklistItem).toHaveAttribute('aria-pressed', 'true');
    expect(markReadyButton).toBeEnabled();
  });
});
