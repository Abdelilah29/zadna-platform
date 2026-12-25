import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import type { ColumnDef } from '@tanstack/react-table';
import {
  AlertTriangle,
  Leaf,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  createSupplierProduct,
  deleteSupplierProduct,
  getSupplierProducts,
  updateSupplierProduct,
} from '@/api/supplier';
import { getCategories } from '@/api/reference';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { useAuthStore } from '@/features/auth/authStore';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { CloudinaryImageUpload } from '@/components/ui/CloudinaryImageUpload';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import { formatDzd, type SupportedLang } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { SupplierProduct } from '@/api/types';

const decimalPositive = z
  .string()
  .trim()
  .refine((v) => /^\d+(\.\d{1,3})?$/.test(v) && Number(v) > 0, 'Must be > 0');

const positiveMoney = z
  .string()
  .trim()
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0, 'Must be > 0');

const decimalNonNegative = z
  .string()
  .trim()
  .refine((v) => /^\d+(\.\d{1,3})?$/.test(v) && Number(v) >= 0, 'Must be >= 0');

const productFormSchema = z
  .object({
    sku: z.string().trim().min(2).max(40),
    name_fr: z.string().trim().min(2).max(120),
    name_ar: z.string().trim().min(2).max(120),
    description_fr: z.string().trim().max(500),
    description_ar: z.string().trim().max(500),
    category_id: z.string().trim().min(1),
    unit_type: z.enum(['UNIT', 'WEIGHT_KG']),
    base_price_dzd: positiveMoney,
    qty_step: decimalPositive,
    min_order_qty: decimalPositive,
    antigaspi_stock_threshold: decimalNonNegative,
    is_fresh: z.boolean(),
    image_url: z
      .string()
      .trim()
      .optional()
      .refine((value) => {
        if (!value) return true;
        if (/^\/products\/[a-z0-9-]+\.jpg$/i.test(value)) return true;
        try {
          return ['http:', 'https:'].includes(new URL(value).protocol);
        } catch {
          return false;
        }
      }),
  })
  .superRefine((values, ctx) => {
    if (values.unit_type !== 'UNIT') return;
    for (const field of ['qty_step', 'min_order_qty', 'antigaspi_stock_threshold'] as const) {
      if (!Number.isInteger(Number(values[field]))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field],
          message: 'Unit quantities must be whole numbers',
        });
      }
    }
  });

type ProductFormValues = z.infer<typeof productFormSchema>;

const EMPTY_FORM_VALUES: ProductFormValues = {
  sku: '',
  name_fr: '',
  name_ar: '',
  description_fr: '',
  description_ar: '',
  category_id: '',
  unit_type: 'WEIGHT_KG',
  base_price_dzd: '100.00',
  qty_step: '0.500',
  min_order_qty: '1.000',
  antigaspi_stock_threshold: '10.000',
  is_fresh: true,
  image_url: '',
};

export function SupplierProductsPage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const user = useAuthStore((s) => s.user);
  const isVerified = Boolean(user?.supplier_profile?.is_verified);
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<SupplierProduct | null>(null);
  const [formServerError, setFormServerError] = useState<string | null>(null);
  const [deactivatingProduct, setDeactivatingProduct] = useState<SupplierProduct | null>(null);

  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: getCategories,
  });

  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, lang === 'ar' ? c.name_ar : c.name_fr);
    }
    return map;
  }, [categories, lang]);

  const productsQuery = useQuery({
    queryKey: queryKeys.supplierProducts({
      q: search.trim() || undefined,
      is_active: statusFilter === 'all' ? undefined : statusFilter === 'active',
      page,
      page_size: 20,
    }),
    queryFn: () =>
      getSupplierProducts({
        q: search.trim() || undefined,
        is_active: statusFilter === 'all' ? undefined : statusFilter === 'active',
        page,
        page_size: 20,
      }),
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: EMPTY_FORM_VALUES,
  });

  const watched = watch();

  useEffect(() => {
    if (!formOpen) return;
    setFormServerError(null);
    if (editingProduct) {
      reset({
        sku: editingProduct.sku,
        name_fr: editingProduct.name_fr,
        name_ar: editingProduct.name_ar,
        description_fr: editingProduct.description_fr,
        description_ar: editingProduct.description_ar,
        category_id: editingProduct.category_id,
        unit_type: editingProduct.unit_type,
        base_price_dzd: editingProduct.base_price_dzd,
        qty_step: editingProduct.qty_step,
        min_order_qty: editingProduct.min_order_qty,
        antigaspi_stock_threshold: editingProduct.antigaspi_stock_threshold,
        is_fresh: editingProduct.is_fresh,
        image_url: editingProduct.image_url ?? '',
      });
    } else {
      reset({
        ...EMPTY_FORM_VALUES,
        category_id: categories[0]?.id ?? '',
      });
    }
  }, [formOpen, editingProduct, categories, reset]);

  const invalidateSupplierQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['supplier', 'products'] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.supplierDashboard }),
    ]);
  };

  const saveMutation = useMutation({
    mutationFn: async (values: ProductFormValues) => {
      const payload = {
        ...values,
        sku: values.sku.trim().toUpperCase(),
        image_url: values.image_url?.trim() ? values.image_url.trim() : null,
      };
      if (editingProduct) {
        return updateSupplierProduct(editingProduct.id, payload);
      }
      return createSupplierProduct(payload);
    },
    onSuccess: async () => {
      await invalidateSupplierQueries();
      pushToast({
        tone: 'success',
        title: editingProduct ? t('supplier.productUpdated') : t('supplier.productCreated'),
      });
      setFormOpen(false);
      setEditingProduct(null);
    },
    onError: (err) => {
      const message = translateApiError(err);
      setFormServerError(message);
      pushToast({
        tone: 'error',
        title: message,
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => deleteSupplierProduct(id),
    onSuccess: async () => {
      await invalidateSupplierQueries();
      pushToast({ tone: 'info', title: t('supplier.productDeactivated') });
      setDeactivatingProduct(null);
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const reactivateMutation = useMutation({
    mutationFn: (id: string) => updateSupplierProduct(id, { is_active: true }),
    onSuccess: async () => {
      await invalidateSupplierQueries();
      pushToast({ tone: 'success', title: t('supplier.productReactivated') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const columns = useMemo<ColumnDef<SupplierProduct, unknown>[]>(
    () => [
      {
        id: 'product',
        header: t('supplier.colProduct'),
        accessorFn: (row) => (lang === 'ar' ? row.name_ar : row.name_fr),
        cell: ({ row }) => {
          const product = row.original;
          const displayName = lang === 'ar' ? product.name_ar : product.name_fr;
          return (
            <div className="flex min-w-[200px] items-center gap-3">
              {product.image_url ? (
                <img
                  src={product.image_url}
                  width={1024}
                  height={1024}
                  alt={displayName}
                  loading="lazy"
                  className="h-10 w-10 shrink-0 rounded-btn border border-olive/10 object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-cream text-olive">
                  <Package className="h-4 w-4" strokeWidth={1.75} />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-charcoal">{displayName}</p>
                <p className="text-xs text-charcoal/65">
                  <Ltr>{product.sku}</Ltr>
                </p>
              </div>
            </div>
          );
        },
      },
      {
        id: 'category',
        header: t('supplier.colCategory'),
        accessorFn: (row) => categoryMap.get(row.category_id) ?? '—',
        cell: ({ getValue }) => (
          <span className="whitespace-nowrap text-xs text-charcoal/80">{String(getValue())}</span>
        ),
      },
      {
        id: 'price',
        header: t('supplier.colPrice'),
        accessorFn: (row) => row.base_price_dzd,
        cell: ({ row }) => (
          <div className="whitespace-nowrap">
            <p className="font-sora text-sm font-bold text-charcoal tabular-figures">
              {formatDzd(row.original.base_price_dzd, lang)}
            </p>
            <p className="text-[11px] text-charcoal/65">
              / {t(`supplier.unitLabel${row.original.unit_type}`)}
            </p>
          </div>
        ),
      },
      {
        id: 'status',
        header: t('supplier.colStatus'),
        accessorFn: (row) => (row.is_active ? 'active' : 'inactive'),
        cell: ({ row }) => {
          const active = row.original.is_active;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold text-charcoal',
                  active ? 'border-green/30 bg-green/15' : 'border-terracotta/30 bg-terracotta/12',
                )}
              >
                {active ? t('supplier.activeLabel') : t('supplier.inactiveLabel')}
              </span>
              {!isVerified && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber/35 bg-amber/15 px-2 py-0.5 text-[11px] font-medium text-charcoal">
                  <AlertTriangle className="h-3 w-3 text-amber" strokeWidth={2} />
                  <span>{t('supplier.pendingVerificationBadge')}</span>
                </span>
              )}
              {row.original.is_fresh && (
                <span className="inline-flex items-center gap-1 rounded-full bg-cream px-2 py-0.5 text-[11px] font-medium text-olive">
                  <Leaf className="h-3 w-3" strokeWidth={1.75} />
                  <span>{t('supplier.freshLabel')}</span>
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: t('supplier.colActions'),
        enableSorting: false,
        cell: ({ row }) => {
          const product = row.original;
          return (
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                icon={<Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />}
                onClick={() => {
                  setEditingProduct(product);
                  setFormOpen(true);
                }}
              >
                {t('supplier.editAction')}
              </Button>
              {product.is_active ? (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t('supplier.deactivateAction')}
                  className="text-terracotta hover:bg-terracotta/10"
                  onClick={() => setDeactivatingProduct(product)}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t('supplier.reactivateAction')}
                  loading={
                    reactivateMutation.isPending && reactivateMutation.variables === product.id
                  }
                  onClick={() => reactivateMutation.mutate(product.id)}
                >
                  <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [categoryMap, isVerified, lang, reactivateMutation, t],
  );

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormOpen(true);
  };

  const previewName =
    lang === 'ar'
      ? watched.name_ar || watched.name_fr || t('supplier.colProduct')
      : watched.name_fr || watched.name_ar || t('supplier.colProduct');
  const previewDesc =
    lang === 'ar'
      ? watched.description_ar || watched.description_fr
      : watched.description_fr || watched.description_ar;
  const previewCategory = categoryMap.get(watched.category_id) ?? '—';

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">{t('supplier.productsTitle')}</h1>
          <p className="mt-1 text-sm text-charcoal/70">{t('supplier.productsSubtitle')}</p>
        </div>
        <Button
          variant="primary"
          icon={<Plus className="h-4 w-4" strokeWidth={2} />}
          onClick={openCreateModal}
        >
          {t('supplier.addProduct')}
        </Button>
      </div>

      {/* Filters */}
      <div className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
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
            placeholder={t('supplier.searchProductsPlaceholder')}
            className="block w-full rounded-btn border border-olive/20 bg-white py-2 ps-9 pe-3 text-sm text-charcoal placeholder:text-charcoal/45"
          />
        </div>

        <div className="flex items-center gap-1.5 rounded-btn bg-cream p-1">
          {(['all', 'active', 'inactive'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => {
                setStatusFilter(mode);
                setPage(1);
              }}
              className={cn(
                'rounded-btn px-3 py-1.5 text-xs font-semibold transition',
                statusFilter === mode
                  ? 'bg-olive text-cream shadow-rest'
                  : 'text-charcoal/75 hover:text-charcoal',
              )}
            >
              {mode === 'all'
                ? t('supplier.filterAll')
                : mode === 'active'
                  ? t('supplier.filterActive')
                  : t('supplier.filterInactive')}
            </button>
          ))}
        </div>
      </div>

      {productsQuery.isError && (
        <ErrorBanner
          message={translateApiError(productsQuery.error)}
          onRetry={() => void productsQuery.refetch()}
        />
      )}
      {categoriesQuery.isError && (
        <ErrorBanner
          message={translateApiError(categoriesQuery.error)}
          onRetry={() => void categoriesQuery.refetch()}
        />
      )}

      <DataTable
        data={productsQuery.data?.items ?? []}
        columns={columns}
        loading={productsQuery.isLoading}
        page={page}
        pageSize={20}
        total={productsQuery.data?.total ?? 0}
        onPageChange={setPage}
        emptyState={
          <EmptyState
            icon={<Package className="h-6 w-6" strokeWidth={1.75} />}
            title={t('supplier.emptyProductsTitle')}
            description={t('supplier.emptyProductsBody')}
            action={
              <Button
                variant="primary"
                icon={<Plus className="h-4 w-4" strokeWidth={2} />}
                onClick={openCreateModal}
              >
                {t('supplier.addProduct')}
              </Button>
            }
          />
        }
      />

      {/* Create / Edit Modal with live preview */}
      <Modal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingProduct(null);
        }}
        size="full"
        title={editingProduct ? t('supplier.editProduct') : t('supplier.addProduct')}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setFormOpen(false);
                setEditingProduct(null);
              }}
            >
              {t('supplier.formCancel')}
            </Button>
            <Button
              variant="primary"
              loading={saveMutation.isPending}
              onClick={() => void handleSubmit((values) => saveMutation.mutate(values))()}
            >
              {editingProduct ? t('supplier.formSave') : t('supplier.formCreate')}
            </Button>
          </div>
        }
      >
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleSubmit((values) => saveMutation.mutate(values))}
            className="space-y-4 lg:col-span-2"
            noValidate
          >
            {formServerError && <ErrorBanner message={formServerError} />}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-charcoal">
                  {t('supplier.formSku')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  {...register('sku')}
                  placeholder="ZDN-PRD-001"
                  className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
                />
                {errors.sku && (
                  <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-charcoal">
                  {t('supplier.formCategory')}
                </label>
                <select
                  {...register('category_id')}
                  className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'ar' ? c.name_ar : c.name_fr}
                    </option>
                  ))}
                </select>
                {errors.category_id && (
                  <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-charcoal">
                  {t('supplier.formNameFr')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  {...register('name_fr')}
                  className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
                />
                {errors.name_fr && (
                  <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">
                  {t('supplier.formNameAr')}
                </label>
                <input
                  type="text"
                  dir="rtl"
                  {...register('name_ar')}
                  className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
                />
                {errors.name_ar && (
                  <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-charcoal">
                  {t('supplier.formDescFr')}
                </label>
                <textarea
                  rows={2}
                  dir="ltr"
                  {...register('description_fr')}
                  className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">
                  {t('supplier.formDescAr')}
                </label>
                <textarea
                  rows={2}
                  dir="rtl"
                  {...register('description_ar')}
                  className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-charcoal">
                  {t('supplier.formUnitType')}
                </label>
                <select
                  {...register('unit_type')}
                  className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
                >
                  <option value="WEIGHT_KG">{t('supplier.unitLabelWEIGHT_KG')}</option>
                  <option value="UNIT">{t('supplier.unitLabelUNIT')}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">
                  {t('supplier.formBasePrice')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  {...register('base_price_dzd')}
                  className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
                />
                {errors.base_price_dzd && (
                  <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">
                  {t('supplier.formAntigaspiThreshold')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  {...register('antigaspi_stock_threshold')}
                  className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
                />
                {errors.antigaspi_stock_threshold && (
                  <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-charcoal">
                  {t('supplier.formQtyStep')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  {...register('qty_step')}
                  className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
                />
                {errors.qty_step && (
                  <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal">
                  {t('supplier.formMinOrderQty')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  {...register('min_order_qty')}
                  className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
                />
                {errors.min_order_qty && (
                  <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-charcoal">
                {t('supplier.formImageUrl')}
              </label>
              <input
                type="text"
                dir="ltr"
                {...register('image_url')}
                placeholder="https://res.cloudinary.com/..."
                className="mt-1 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
              />
              <CloudinaryImageUpload
                label={t('supplier.uploadImage')}
                onUpload={(url) => setValue('image_url', url, { shouldDirty: true })}
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-btn border border-olive/15 bg-cream/40 px-3.5 py-2.5 text-sm text-charcoal">
              <input
                type="checkbox"
                {...register('is_fresh')}
                className="h-4 w-4 rounded border-olive/30 text-olive"
              />
              <span>{t('supplier.formIsFresh')}</span>
            </label>
          </form>

          {/* Live Preview */}
          <aside className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-charcoal/70">
              {t('supplier.livePreview')}
            </p>
            <div className="surface-card overflow-hidden">
              <div className="aspect-[4/3] w-full bg-cream">
                {watched.image_url?.trim() ? (
                  <img
                    src={watched.image_url.trim()}
                    width={800}
                    height={600}
                    alt={previewName}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-olive/45">
                    <Package className="h-10 w-10" strokeWidth={1.5} />
                  </div>
                )}
              </div>
              <div className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-cream px-2 py-0.5 text-[11px] font-medium text-earth">
                    {previewCategory}
                  </span>
                  {watched.is_fresh && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-green/15 px-2 py-0.5 text-[11px] font-medium text-charcoal">
                      <Leaf className="h-3 w-3 text-green" strokeWidth={2} />
                      {t('supplier.freshLabel')}
                    </span>
                  )}
                  {!isVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber/15 px-2 py-0.5 text-[11px] font-medium text-charcoal">
                      <AlertTriangle className="h-3 w-3 text-amber" strokeWidth={2} />
                      {t('supplier.pendingVerificationBadge')}
                    </span>
                  )}
                </div>
                <h3 className="text-base font-bold text-charcoal">{previewName}</h3>
                {previewDesc && (
                  <p className="line-clamp-2 text-xs text-charcoal/70">{previewDesc}</p>
                )}
                <div className="flex items-baseline justify-between border-t border-olive/10 pt-2.5">
                  <span className="font-sora text-lg font-bold text-charcoal tabular-figures">
                    {/^\d+(\.\d+)?$/.test(watched.base_price_dzd || '')
                      ? formatDzd(watched.base_price_dzd, lang)
                      : '—'}
                  </span>
                  <span className="text-xs text-charcoal/65">
                    / {t(`supplier.unitLabel${watched.unit_type}`)}
                  </span>
                </div>
                <p className="text-[11px] text-charcoal/60">
                  SKU: <Ltr>{watched.sku?.trim().toUpperCase() || '—'}</Ltr>
                </p>
              </div>
            </div>
          </aside>
        </div>
      </Modal>

      {/* Soft delete confirm modal */}
      <Modal
        open={Boolean(deactivatingProduct)}
        onClose={() => setDeactivatingProduct(null)}
        dangerHeader
        size="sm"
        title={t('supplier.deactivateTitle')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeactivatingProduct(null)}>
              {t('supplier.formCancel')}
            </Button>
            <Button
              variant="destructive"
              loading={deactivateMutation.isPending}
              onClick={() => {
                if (deactivatingProduct) deactivateMutation.mutate(deactivatingProduct.id);
              }}
            >
              {t('supplier.confirmDeactivate')}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-charcoal/85">
          {t('supplier.deactivateBody', {
            name: deactivatingProduct
              ? lang === 'ar'
                ? deactivatingProduct.name_ar
                : deactivatingProduct.name_fr
              : '',
          })}
        </p>
      </Modal>
    </div>
  );
}
