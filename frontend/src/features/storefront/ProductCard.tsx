import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Leaf, Plus, Sprout } from 'lucide-react';
import type { Product } from '@/api/types';
import { AntiGaspiBadge, OriginBadge, UnitChip } from '@/components/ui/Badges';
import { Ltr } from '@/components/ui/Ltr';
import { StatusPill } from '@/components/ui/StatusPill';
import { formatDzd, type SupportedLang } from '@/lib/format';
import { cn } from '@/lib/cn';

export function ProductCard({ product }: { product: Product }) {
  const { t, i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const title = lang === 'ar' ? product.name_ar : product.name_fr;
  const secondaryTitle = lang === 'ar' ? product.name_fr : product.name_ar;
  const supplierName =
    lang === 'ar' ? product.supplier.farm_name_ar : product.supplier.farm_name_fr;

  const pillStatus =
    product.availability === 'COMING_SOON'
      ? 'COMING_SOON'
      : product.availability === 'UNAVAILABLE'
        ? 'UNAVAILABLE'
        : product.stock_status;

  return (
    <Link
      to={`/produit/${product.id}`}
      className={cn(
        'surface-card zadna-card-interactive group flex flex-col overflow-hidden p-3.5',
      )}
    >
      {/* Visual header / product photo */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-card-compact bg-cream">
        {product.image_url ? (
          <img
            src={product.image_url}
            width={800}
            height={600}
            alt={title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-cream to-olive/10 p-4 text-olive/70">
            <Sprout className="h-10 w-10" strokeWidth={1.5} />
            <span className="mt-1.5 text-[11px] font-medium text-charcoal/60">
              {lang === 'ar' ? product.category.name_ar : product.category.name_fr}
            </span>
          </div>
        )}

        <div className="absolute start-2.5 top-2.5 flex flex-wrap gap-1.5">
          <StatusPill status={pillStatus} />
        </div>

        {product.is_in_season && (
          <span className="absolute bottom-2.5 start-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-olive shadow-rest">
            <Leaf className="h-3 w-3 text-green" strokeWidth={1.75} />
            <span>{t('storefront.inSeasonBadge')}</span>
          </span>
        )}
      </div>

      {/* Body */}
      <div className="mt-3 flex flex-1 flex-col justify-between gap-2.5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <OriginBadge wilayaName={supplierName} wilayaCode={product.supplier.wilaya_code} />
            <UnitChip unitType={product.unit_type} />
          </div>

          <h3 className="mt-2 line-clamp-2 text-sm font-bold text-charcoal">{title}</h3>
          <p className="mt-0.5 truncate text-xs text-charcoal/60">{secondaryTitle}</p>

          {product.antigaspi_active && (
            <div className="mt-2">
              <AntiGaspiBadge
                discountPct={product.antigaspi_discount_pct}
                basePriceDzd={product.base_price_dzd}
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-olive/10 pt-2.5">
          <div>
            <div className="font-sora text-base font-bold text-olive">
              <Ltr>{formatDzd(product.effective_price_dzd, lang)}</Ltr>
            </div>
            {product.unit_type === 'WEIGHT_KG' && (
              <div className="text-[11px] text-charcoal/60">
                <Ltr>/ kg</Ltr>
              </div>
            )}
          </div>

          <span
            className={cn(
              'flex h-9 w-9 items-center justify-center rounded-full transition',
              product.availability === 'IN_STOCK'
                ? 'bg-olive text-cream group-hover:bg-olive/90'
                : 'border border-olive/20 bg-cream text-olive',
            )}
            aria-hidden="true"
          >
            {product.availability === 'IN_STOCK' ? (
              <Plus className="h-4 w-4" strokeWidth={2} />
            ) : (
              <ArrowRight className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
            )}
          </span>
        </div>
      </div>
    </Link>
  );
}
