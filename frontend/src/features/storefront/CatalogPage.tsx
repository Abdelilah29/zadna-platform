import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Leaf, Sparkles } from 'lucide-react';
import { getCatalog } from '@/api/catalog';
import { getCategories } from '@/api/reference';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { ProductCard } from '@/features/storefront/ProductCard';
import { useWilayaStore } from '@/features/storefront/wilayaStore';
import { cn } from '@/lib/cn';
import type { SupportedLang } from '@/lib/format';

export function CatalogPage() {
  const { t, i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const wilayaCode = useWilayaStore((s) => s.wilayaCode);
  const [searchParams, setSearchParams] = useSearchParams();

  const category = searchParams.get('category') ?? '';
  const q = searchParams.get('q') ?? '';
  const inSeason = searchParams.get('in_season') === 'true';
  const antigaspi = searchParams.get('antigaspi') === 'true';
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);
  const pageSize = 12;

  const { data: categories = [] } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: getCategories,
    staleTime: 300_000,
  });

  const catalogQuery = useQuery({
    queryKey: queryKeys.catalog({
      wilaya: wilayaCode,
      category: category || undefined,
      q: q || undefined,
      in_season: inSeason || undefined,
      antigaspi: antigaspi || undefined,
      page,
      page_size: pageSize,
    }),
    queryFn: () =>
      getCatalog({
        wilaya: wilayaCode,
        category: category || undefined,
        q: q || undefined,
        in_season: inSeason || undefined,
        antigaspi: antigaspi || undefined,
        page,
        page_size: pageSize,
      }),
  });

  const updateParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (!value) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const resetFilters = () => {
    setSearchParams(new URLSearchParams());
  };

  const total = catalogQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">{t('storefront.navCatalog')}</h1>
          <p className="text-sm text-charcoal/70">{t('storefront.subtitle')}</p>
        </div>

        {(category || q || inSeason || antigaspi) && (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            {t('storefront.resetFilters')}
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="surface-card-compact flex flex-wrap items-center gap-2 p-3.5">
        <button
          type="button"
          onClick={() => updateParam('category', null)}
          className={cn(
            'rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
            !category ? 'bg-olive text-cream' : 'bg-cream text-charcoal hover:bg-olive/10',
          )}
        >
          {t('storefront.allCategories')}
        </button>

        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => updateParam('category', category === cat.slug ? null : cat.slug)}
            className={cn(
              'rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
              category === cat.slug
                ? 'bg-olive text-cream'
                : 'bg-cream text-charcoal hover:bg-olive/10',
            )}
          >
            {lang === 'ar' ? cat.name_ar : cat.name_fr}
          </button>
        ))}

        <div className="ms-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => updateParam('in_season', inSeason ? null : 'true')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition',
              inSeason
                ? 'border-green bg-green text-white'
                : 'border-olive/20 bg-white text-charcoal hover:border-olive/40',
            )}
          >
            <Leaf className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{t('storefront.filterInSeason')}</span>
          </button>

          <button
            type="button"
            onClick={() => updateParam('antigaspi', antigaspi ? null : 'true')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition',
              antigaspi
                ? 'border-terracotta bg-terracotta text-white'
                : 'border-olive/20 bg-white text-charcoal hover:border-olive/40',
            )}
          >
            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{t('storefront.filterAntigaspi')}</span>
          </button>
        </div>
      </div>

      {catalogQuery.isError && (
        <ErrorBanner
          message={translateApiError(catalogQuery.error)}
          requestId={isApiClientError(catalogQuery.error) ? catalogQuery.error.requestId : null}
          onRetry={() => void catalogQuery.refetch()}
        />
      )}

      {catalogQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <CardSkeleton key={idx} />
          ))}
        </div>
      ) : (catalogQuery.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          title={t('storefront.noProducts')}
          description={t('storefront.noProductsDesc')}
          action={
            <Button variant="secondary" onClick={resetFilters}>
              {t('storefront.resetFilters')}
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {catalogQuery.data?.items.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => updateParam('page', String(page - 1))}
                icon={<ChevronLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />}
              >
                {t('common.back')}
              </Button>
              <span className="text-xs font-semibold text-charcoal">
                <Ltr>
                  {page} / {totalPages}
                </Ltr>
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => updateParam('page', String(page + 1))}
                icon={<ChevronRight className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />}
              >
                <Ltr>{page + 1}</Ltr>
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
