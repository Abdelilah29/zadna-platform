import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Leaf, Sparkles } from 'lucide-react';
import { getCatalog } from '@/api/catalog';
import { getCategories } from '@/api/reference';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { HeritageBackground } from '@/components/ui/HeritageBackground';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { ProductCard } from '@/features/storefront/ProductCard';
import { useWilayaStore } from '@/features/storefront/wilayaStore';
import type { SupportedLang } from '@/lib/format';

export function HomePage() {
  const { t, i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const wilayaCode = useWilayaStore((s) => s.wilayaCode);

  const { data: categories = [] } = useQuery({
    queryKey: queryKeys.categories,
    queryFn: getCategories,
    staleTime: 300_000,
  });

  const antigaspiQuery = useQuery({
    queryKey: queryKeys.catalog({ wilaya: wilayaCode, antigaspi: true, page_size: 4 }),
    queryFn: () => getCatalog({ wilaya: wilayaCode, antigaspi: true, page_size: 4 }),
  });

  const seasonQuery = useQuery({
    queryKey: queryKeys.catalog({ wilaya: wilayaCode, in_season: true, page_size: 4 }),
    queryFn: () => getCatalog({ wilaya: wilayaCode, in_season: true, page_size: 4 }),
  });

  const mainQuery = useQuery({
    queryKey: queryKeys.catalog({ wilaya: wilayaCode, page: 1, page_size: 8 }),
    queryFn: () => getCatalog({ wilaya: wilayaCode, page: 1, page_size: 8 }),
  });

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-card bg-olive p-6 text-cream shadow-rest md:p-10">
        <HeritageBackground
          motif="zellij"
          className="absolute -end-10 -top-10 h-72 w-72 opacity-10"
        />
        <HeritageBackground
          motif="olive-branch"
          className="absolute bottom-2 end-8 hidden h-28 w-44 md:block"
        />
        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-green/25 px-3 py-1 text-xs font-semibold text-cream">
            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{t('storefront.heroEyebrow')}</span>
          </span>
          <h1 className="mt-4 text-2xl font-bold leading-tight text-cream md:text-4xl">
            {t('storefront.heroTitle')}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-cream/90 md:text-base">
            {t('storefront.heroBody')}
          </p>
          <p className="mt-3 font-arabic text-sm text-cream/85">«{t('common.slogan')}»</p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/produits"
              className="zadna-btn-motion inline-flex min-h-[44px] items-center gap-2 rounded-btn bg-cream px-5 py-2.5 text-sm font-bold text-olive shadow-rest hover:bg-white"
            >
              <span>{t('storefront.exploreCatalog')}</span>
              <ArrowRight className="h-4 w-4 rtl:rotate-180" strokeWidth={2} />
            </Link>
          </div>
        </div>
      </section>

      {/* Categories strip */}
      <section>
        <h2 className="text-lg font-bold text-charcoal md:text-xl">
          {t('storefront.categoriesTitle')}
        </h2>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
          <Link
            to="/produits"
            className="shrink-0 rounded-full bg-olive px-4 py-2 text-xs font-semibold text-cream shadow-rest"
          >
            {t('storefront.allCategories')}
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/produits?category=${encodeURIComponent(cat.slug)}`}
              className="shrink-0 rounded-full border border-olive/15 bg-white px-4 py-2 text-xs font-semibold text-charcoal shadow-rest transition hover:border-olive/40 hover:bg-cream/60"
            >
              {lang === 'ar' ? cat.name_ar : cat.name_fr}
            </Link>
          ))}
        </div>
      </section>

      {/* Anti-Gaspi -40% */}
      {(antigaspiQuery.data?.items.length ?? 0) > 0 && (
        <section>
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold text-charcoal md:text-xl">
              <Sparkles className="h-5 w-5 text-terracotta" strokeWidth={1.75} />
              <span>{t('storefront.antigaspiSection')}</span>
            </h2>
            <Link
              to="/produits?antigaspi=true"
              className="text-xs font-semibold text-olive hover:underline"
            >
              {t('storefront.seeAll')}
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {antigaspiQuery.data?.items.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* Produits de saison */}
      {(seasonQuery.data?.items.length ?? 0) > 0 && (
        <section>
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold text-charcoal md:text-xl">
              <Leaf className="h-5 w-5 text-green" strokeWidth={1.75} />
              <span>{t('storefront.seasonSection')}</span>
            </h2>
            <Link
              to="/produits?in_season=true"
              className="text-xs font-semibold text-olive hover:underline"
            >
              {t('storefront.seeAll')}
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {seasonQuery.data?.items.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* Main local catalog */}
      <section>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-charcoal md:text-xl">
            {t('storefront.localCatalogSection')}
          </h2>
          <Link to="/produits" className="text-xs font-semibold text-olive hover:underline">
            {t('storefront.seeAll')}
          </Link>
        </div>

        {mainQuery.isError && (
          <div className="mt-4">
            <ErrorBanner
              message={translateApiError(mainQuery.error)}
              requestId={isApiClientError(mainQuery.error) ? mainQuery.error.requestId : null}
              onRetry={() => void mainQuery.refetch()}
            />
          </div>
        )}

        {mainQuery.isLoading ? (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <CardSkeleton key={idx} />
            ))}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {mainQuery.data?.items.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
