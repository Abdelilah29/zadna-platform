import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, MapPin, Search } from 'lucide-react';
import { getWilayas } from '@/api/reference';
import { queryKeys } from '@/api/queryKeys';
import { Modal } from '@/components/ui/Modal';
import { Ltr } from '@/components/ui/Ltr';
import { useWilayaStore } from '@/features/storefront/wilayaStore';
import { cn } from '@/lib/cn';
import type { SupportedLang } from '@/lib/format';

export function WilayaPickerModal() {
  const { t, i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const pickerOpen = useWilayaStore((s) => s.pickerOpen);
  const setPickerOpen = useWilayaStore((s) => s.setPickerOpen);
  const wilayaCode = useWilayaStore((s) => s.wilayaCode);
  const setWilayaCode = useWilayaStore((s) => s.setWilayaCode);
  const [search, setSearch] = useState('');

  const { data: wilayas = [], isLoading } = useQuery({
    queryKey: queryKeys.wilayas,
    queryFn: getWilayas,
    staleTime: 300_000,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return wilayas;
    return wilayas.filter(
      (w) =>
        w.name_fr.toLowerCase().includes(q) ||
        w.name_ar.toLowerCase().includes(q) ||
        String(w.code).includes(q),
    );
  }, [wilayas, search]);

  return (
    <Modal
      open={pickerOpen}
      onClose={() => setPickerOpen(false)}
      title={t('storefront.pickWilayaTitle')}
      subtitle={t('storefront.pickWilayaSubtitle')}
      size="lg"
    >
      <div className="relative">
        <Search
          className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/50"
          strokeWidth={1.75}
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('storefront.searchWilayaPlaceholder')}
          className="w-full rounded-btn border border-olive/20 bg-cream/40 py-2.5 pe-3.5 ps-10 text-sm text-charcoal focus:border-olive focus:bg-white"
        />
      </div>

      {isLoading ? (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div key={idx} className="zadna-skeleton h-12 rounded-btn" />
          ))}
        </div>
      ) : (
        <div className="mt-4 grid max-h-[55vh] grid-cols-1 gap-2 overflow-y-auto pe-1 sm:grid-cols-2">
          {filtered.map((w) => {
            const active = w.code === wilayaCode;
            return (
              <button
                key={w.code}
                type="button"
                disabled={!w.is_served}
                onClick={() => setWilayaCode(w.code)}
                className={cn(
                  'flex min-h-[48px] items-center justify-between gap-2 rounded-btn border px-3.5 py-2 text-start text-sm transition',
                  w.is_served
                    ? active
                      ? 'border-olive bg-olive text-cream shadow-rest'
                      : 'border-olive/15 bg-white text-charcoal hover:border-olive/40 hover:bg-cream/50'
                    : 'cursor-not-allowed border-olive/10 bg-cream/50 text-charcoal/45',
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <MapPin
                    className={cn(
                      'h-4 w-4 shrink-0',
                      active ? 'text-cream' : w.is_served ? 'text-olive' : 'text-charcoal/35',
                    )}
                    strokeWidth={1.75}
                  />
                  <span className="truncate font-medium">
                    <Ltr>{String(w.code).padStart(2, '0')}</Ltr> ·{' '}
                    {lang === 'ar' ? w.name_ar : w.name_fr}
                  </span>
                </span>

                {active ? (
                  <Check className="h-4 w-4 shrink-0" strokeWidth={2} />
                ) : !w.is_served ? (
                  <span className="shrink-0 rounded-full bg-charcoal/10 px-2 py-0.5 text-[10px] font-semibold">
                    {t('storefront.soonServed')}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
