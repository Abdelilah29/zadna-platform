import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  createAdminCategory,
  deleteAdminCategory,
  getAdminCategories,
  getAdminProducts,
  updateAdminCategory,
  updateAdminProduct,
} from '@/api/admin';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import { formatDzd, type SupportedLang } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { Category, SupplierProduct } from '@/api/types';

export function AdminCatalogPage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const [tab, setTab] = useState<'products' | 'categories'>('products');
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'' | 'true' | 'false'>('');
  const [page, setPage] = useState(1);

  // Edit product modal
  const [editProd, setEditProd] = useState<SupplierProduct | null>(null);
  const [pNameFr, setPNameFr] = useState('');
  const [pNameAr, setPNameAr] = useState('');
  const [pDescFr, setPDescFr] = useState('');
  const [pDescAr, setPDescAr] = useState('');
  const [pPrice, setPPrice] = useState('');
  const [pActive, setPActive] = useState(true);

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editCat, setEditCat] = useState<Category | null>(null);
  const [cSlug, setCSlug] = useState('');
  const [cNameFr, setCNameFr] = useState('');
  const [cNameAr, setCNameAr] = useState('');
  const [cParentId, setCParentId] = useState('');
  const [cSort, setCSort] = useState('0');

  const productsQuery = useQuery({
    queryKey: queryKeys.adminProducts({
      q: search.trim() || undefined,
      is_active: activeFilter === '' ? undefined : activeFilter === 'true',
      page,
      page_size: 20,
    }),
    queryFn: () =>
      getAdminProducts({
        q: search.trim() || undefined,
        is_active: activeFilter === '' ? undefined : activeFilter === 'true',
        page,
        page_size: 20,
      }),
  });

  const categoriesQuery = useQuery({
    queryKey: queryKeys.adminCategories,
    queryFn: getAdminCategories,
  });

  const saveProductMutation = useMutation({
    mutationFn: () =>
      updateAdminProduct(editProd!.id, {
        name_fr: pNameFr.trim(),
        name_ar: pNameAr.trim(),
        description_fr: pDescFr.trim(),
        description_ar: pDescAr.trim(),
        base_price_dzd: pPrice.trim(),
        is_active: pActive,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      pushToast({ tone: 'success', title: t('admin.productUpdated') });
      setEditProd(null);
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const saveCategoryMutation = useMutation({
    mutationFn: () => {
      const payload = {
        slug: cSlug.trim().toLowerCase(),
        name_fr: cNameFr.trim(),
        name_ar: cNameAr.trim(),
        parent_id: cParentId || null,
        sort_order: Number(cSort) || 0,
      };
      return editCat ? updateAdminCategory(editCat.id, payload) : createAdminCategory(payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminCategories });
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories });
      pushToast({ tone: 'success', title: t('admin.categorySaved') });
      setCatModalOpen(false);
      setEditCat(null);
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: (id: string) => deleteAdminCategory(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminCategories });
      pushToast({ tone: 'info', title: t('admin.categoryDeleted') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const productColumns = useMemo<ColumnDef<SupplierProduct, unknown>[]>(
    () => [
      {
        id: 'name',
        header: t('admin.tabProducts'),
        accessorKey: 'name_fr',
        cell: ({ row }) => (
          <div>
            <p className="text-sm font-semibold text-charcoal">
              {lang === 'ar' ? row.original.name_ar : row.original.name_fr}
            </p>
            <p className="text-xs text-charcoal/65">
              <Ltr>{row.original.sku}</Ltr>
            </p>
          </div>
        ),
      },
      {
        id: 'price',
        header: t('admin.priceDzd'),
        accessorKey: 'base_price_dzd',
        cell: ({ row }) => (
          <span className="font-sora text-sm font-bold text-charcoal tabular-figures">
            {formatDzd(row.original.base_price_dzd, lang)}
          </span>
        ),
      },
      {
        id: 'status',
        header: t('admin.colStatus'),
        accessorFn: (row) => (row.is_active ? 'active' : 'inactive'),
        cell: ({ row }) => (
          <span
            className={cn(
              'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold text-charcoal',
              row.original.is_active
                ? 'border-green/30 bg-green/15'
                : 'border-terracotta/30 bg-terracotta/12',
            )}
          >
            {row.original.is_active ? t('admin.active') : t('admin.inactive')}
          </span>
        ),
      },
      {
        id: 'actions',
        header: t('admin.colActions'),
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            variant="secondary"
            size="sm"
            icon={<Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />}
            onClick={() => {
              setEditProd(row.original);
              setPNameFr(row.original.name_fr);
              setPNameAr(row.original.name_ar);
              setPDescFr(row.original.description_fr);
              setPDescAr(row.original.description_ar);
              setPPrice(row.original.base_price_dzd);
              setPActive(row.original.is_active);
            }}
          >
            {t('admin.edit')}
          </Button>
        ),
      },
    ],
    [lang, t],
  );

  const categoryColumns = useMemo<ColumnDef<Category, unknown>[]>(
    () => [
      {
        id: 'slug',
        header: t('admin.slug'),
        accessorKey: 'slug',
        cell: ({ getValue }) => (
          <span className="text-xs font-semibold text-olive">
            <Ltr>{String(getValue())}</Ltr>
          </span>
        ),
      },
      { id: 'name_fr', header: t('admin.nameFr'), accessorKey: 'name_fr' },
      { id: 'name_ar', header: t('admin.nameAr'), accessorKey: 'name_ar' },
      { id: 'sort_order', header: t('admin.sortOrder'), accessorKey: 'sort_order' },
      {
        id: 'actions',
        header: t('admin.colActions'),
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditCat(row.original);
                setCSlug(row.original.slug);
                setCNameFr(row.original.name_fr);
                setCNameAr(row.original.name_ar);
                setCParentId(row.original.parent_id ?? '');
                setCSort(String(row.original.sort_order));
                setCatModalOpen(true);
              }}
            >
              {t('admin.edit')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={t('admin.delete')}
              className="text-terracotta hover:bg-terracotta/10"
              onClick={() => deleteCategoryMutation.mutate(row.original.id)}
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} />
            </Button>
          </div>
        ),
      },
    ],
    [deleteCategoryMutation, t],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">{t('admin.catalogTitle')}</h1>
          <p className="mt-1 text-sm text-charcoal/70">{t('admin.catalogSubtitle')}</p>
        </div>

        <div className="flex items-center gap-1 rounded-btn border border-olive/10 bg-white p-1 shadow-rest">
          {(['products', 'categories'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={cn(
                'rounded-btn px-3.5 py-1.5 text-xs font-semibold transition',
                tab === k
                  ? 'bg-olive text-cream shadow-rest'
                  : 'text-charcoal/75 hover:text-charcoal',
              )}
            >
              {k === 'products' ? t('admin.tabProducts') : t('admin.tabCategories')}
            </button>
          ))}
        </div>
      </div>

      {tab === 'products' ? (
        <>
          <div className="surface-card p-4">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative max-w-sm flex-1">
                <Search
                  className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45"
                  strokeWidth={1.75}
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={t('admin.searchProducts')}
                  className="block w-full rounded-btn border border-olive/20 bg-white py-2 ps-9 pe-3 text-sm"
                />
              </div>
              <select
                value={activeFilter}
                onChange={(e) => {
                  setActiveFilter(e.target.value as '' | 'true' | 'false');
                  setPage(1);
                }}
                aria-label={t('admin.filterStatus')}
                className="rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
              >
                <option value="">{t('admin.allStatuses')}</option>
                <option value="true">{t('admin.active')}</option>
                <option value="false">{t('admin.inactive')}</option>
              </select>
            </div>
          </div>

          {productsQuery.isError && (
            <ErrorBanner
              message={translateApiError(productsQuery.error)}
              onRetry={() => void productsQuery.refetch()}
            />
          )}

          <DataTable
            data={productsQuery.data?.items ?? []}
            columns={productColumns}
            loading={productsQuery.isLoading}
            page={page}
            pageSize={20}
            total={productsQuery.data?.total ?? 0}
            onPageChange={setPage}
          />
        </>
      ) : (
        <>
          <div className="flex justify-end">
            <Button
              variant="primary"
              icon={<Plus className="h-4 w-4" strokeWidth={2} />}
              onClick={() => {
                setEditCat(null);
                setCSlug('');
                setCNameFr('');
                setCNameAr('');
                setCParentId('');
                setCSort('0');
                setCatModalOpen(true);
              }}
            >
              {t('admin.addCategory')}
            </Button>
          </div>
          {categoriesQuery.isError && (
            <ErrorBanner
              message={translateApiError(categoriesQuery.error)}
              onRetry={() => void categoriesQuery.refetch()}
            />
          )}
          <DataTable
            data={categoriesQuery.data ?? []}
            columns={categoryColumns}
            loading={categoriesQuery.isLoading}
          />
        </>
      )}

      {/* Edit Product Modal */}
      <Modal
        open={Boolean(editProd)}
        onClose={() => setEditProd(null)}
        title={t('admin.editProduct')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditProd(null)}>
              {t('admin.cancel')}
            </Button>
            <Button
              variant="primary"
              loading={saveProductMutation.isPending}
              onClick={() => saveProductMutation.mutate()}
            >
              {t('admin.save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold">{t('admin.nameFr')}</label>
            <input
              type="text"
              value={pNameFr}
              onChange={(e) => setPNameFr(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('admin.descriptionFr')}</label>
            <textarea
              value={pDescFr}
              onChange={(e) => setPDescFr(e.target.value)}
              rows={3}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('admin.descriptionAr')}</label>
            <textarea
              dir="rtl"
              value={pDescAr}
              onChange={(e) => setPDescAr(e.target.value)}
              rows={3}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('admin.nameAr')}</label>
            <input
              type="text"
              dir="rtl"
              value={pNameAr}
              onChange={(e) => setPNameAr(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('admin.priceDzd')}</label>
            <input
              type="text"
              dir="ltr"
              value={pPrice}
              onChange={(e) => setPPrice(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={pActive}
              onChange={(e) => setPActive(e.target.checked)}
              className="h-4 w-4 rounded border-olive/30 text-olive"
            />
            <span>{t('admin.active')}</span>
          </label>
        </div>
      </Modal>

      {/* Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editCat ? t('admin.editCategory') : t('admin.addCategory')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCatModalOpen(false)}>
              {t('admin.cancel')}
            </Button>
            <Button
              variant="primary"
              loading={saveCategoryMutation.isPending}
              onClick={() => saveCategoryMutation.mutate()}
            >
              {t('admin.save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold">{t('admin.slug')}</label>
            <input
              type="text"
              dir="ltr"
              value={cSlug}
              onChange={(e) => setCSlug(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('admin.nameFr')}</label>
            <input
              type="text"
              value={cNameFr}
              onChange={(e) => setCNameFr(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('admin.nameAr')}</label>
            <input
              type="text"
              dir="rtl"
              value={cNameAr}
              onChange={(e) => setCNameAr(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('admin.parentCategory')}</label>
            <select
              value={cParentId}
              onChange={(e) => setCParentId(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
            >
              <option value="">{t('admin.noParent')}</option>
              {(categoriesQuery.data ?? [])
                .filter((category) => category.id !== editCat?.id)
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name_fr}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('admin.sortOrder')}</label>
            <input
              type="number"
              dir="ltr"
              value={cSort}
              onChange={(e) => setCSort(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
