import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import i18n from '@/i18n';
import { ProductDetailPage } from '@/features/storefront/ProductDetailPage';
import { DEMO_IDS } from '@/mocks/seed';
import { getDb, resetDemoData } from '@/mocks/db';
import { catalogHandlers } from '@/mocks/handlers/catalog';

const server = setupServer(...catalogHandlers);
const API_BASE = 'http://zadna.test/api/v1';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
beforeEach(async () => {
  resetDemoData();
  await i18n.changeLanguage('fr');
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetDemoData();
});
afterAll(() => server.close());

function renderProductDetail(productId: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/produit/${productId}`]}>
        <Routes>
          <Route path="/produit/:id" element={<ProductDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Product alternatives', () => {
  it('returns only other in-stock products in the unavailable product category and wilaya', async () => {
    const target = getDb().products.find((product) => product.sku === 'FRA-001');
    if (!target) throw new Error('Seed unavailable product not found');

    const response = await fetch(`${API_BASE}/catalog/${target.id}/alternatives?wilaya=16`);
    expect(response.status).toBe(200);

    const result = await response.json();
    const items = result.items as Array<{
      id: string;
      category: { id: string };
      availability: string;
    }>;
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((product) => product.id !== target.id)).toBe(true);
    expect(items.every((product) => product.category.id === target.category_id)).toBe(true);
    expect(items.every((product) => product.availability === 'IN_STOCK')).toBe(true);
  });

  it('renders alternative product cards and their images for an unavailable product', async () => {
    const target = getDb().products.find((product) => product.sku === 'FRA-001');
    if (!target) throw new Error('Seed unavailable product not found');
    const alternative = getDb().products.find((product) => {
      if (
        !product.is_active ||
        product.id === target.id ||
        product.category_id !== target.category_id
      ) {
        return false;
      }
      return getDb().inventories.some(
        (row) =>
          row.product_id === product.id &&
          (row.warehouse_id === DEMO_IDS.locAlger || row.warehouse_id === DEMO_IDS.rdcNorth) &&
          Number(row.available_qty) > 0,
      );
    });
    if (!alternative) throw new Error('Seed in-stock alternative not found');
    renderProductDetail(target.id);

    await screen.findByRole('heading', { name: 'Alternatives disponibles dans votre wilaya' });
    const alternativeLink = await waitFor(() => {
      const link = screen
        .getAllByRole('link')
        .find((candidate) => candidate.getAttribute('href') === `/produit/${alternative.id}`);
      if (!link) throw new Error('Alternative product link not rendered');
      return link;
    });
    expect(alternativeLink).toHaveAttribute('href', expect.stringMatching(/^\/produit\//));
    expect(within(alternativeLink).getByRole('img')).toHaveAttribute(
      'src',
      expect.stringContaining('/products/'),
    );
  });

  it('shows a retryable error when the alternatives request fails', async () => {
    const target = getDb().products.find((product) => product.sku === 'FRA-001');
    if (!target) throw new Error('Seed unavailable product not found');
    server.use(
      http.get('*/api/v1/catalog/:productId/alternatives', () =>
        HttpResponse.json(
          { error: { code: 'STATE_CONFLICT', message: 'Temporary alternatives error' } },
          { status: 500 },
        ),
      ),
    );

    renderProductDetail(target.id);

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });
});
