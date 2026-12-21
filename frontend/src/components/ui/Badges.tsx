import { MapPin, Tag, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { UnitType } from '@/api/types';
import { Ltr } from '@/components/ui/Ltr';
import { formatDzd, type SupportedLang } from '@/lib/format';
import { cn } from '@/lib/cn';

export function OriginBadge({
  wilayaName,
  wilayaCode,
  className,
}: {
  wilayaName: string;
  wilayaCode: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full bg-earth/12 px-2.5 py-0.5 text-xs font-medium text-charcoal',
        className,
      )}
    >
      <MapPin className="h-3.5 w-3.5 shrink-0 text-earth" strokeWidth={1.75} aria-hidden="true" />
      <span>{wilayaName}</span>
      <span aria-hidden="true">·</span>
      <Ltr>{String(wilayaCode).padStart(2, '0')}</Ltr>
    </span>
  );
}

export function UnitChip({ unitType, className }: { unitType: UnitType; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border border-olive/15 bg-cream px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-charcoal/80',
        className,
      )}
    >
      <Tag className="h-3 w-3 text-olive" strokeWidth={1.75} aria-hidden="true" />
      <Ltr>{unitType === 'UNIT' ? 'UNIT' : 'WEIGHT · kg'}</Ltr>
    </span>
  );
}

export function AntiGaspiBadge({
  discountPct = '40',
  basePriceDzd,
  className,
}: {
  discountPct?: string;
  basePriceDzd?: string;
  className?: string;
}) {
  const { i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const pct = Number(discountPct).toFixed(0);

  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span className="inline-flex items-center gap-1 rounded-full bg-terracotta px-2.5 py-0.5 text-xs font-semibold text-white">
        <Sparkles className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        <Ltr>{`Anti-Gaspi -${pct}%`}</Ltr>
      </span>
      {basePriceDzd && (
        <span className="text-xs text-charcoal/60 line-through">
          <Ltr>{formatDzd(basePriceDzd, lang)}</Ltr>
        </span>
      )}
    </span>
  );
}
