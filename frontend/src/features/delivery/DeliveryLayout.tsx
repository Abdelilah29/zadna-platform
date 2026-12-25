import { NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Globe, Truck, User } from 'lucide-react';
import { Ltr } from '@/components/ui/Ltr';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { NotificationCenter } from '@/components/ui/NotificationCenter';
import { HeritageBackground } from '@/components/ui/HeritageBackground';
import { cn } from '@/lib/cn';
import type { SupportedLang } from '@/lib/format';

export function DeliveryLayout() {
  const { t, i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const handleToggleLang = () => {
    void i18n.changeLanguage(lang === 'fr' ? 'ar' : 'fr');
  };

  return (
    <div className="min-h-screen bg-cream text-charcoal">
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-cream shadow-overlay">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 overflow-hidden bg-olive px-4 py-3 text-cream shadow-sticky">
          <HeritageBackground motif="fennec" className="absolute -end-2 -top-5 h-20 w-20" />
          <div className="relative z-10 flex min-w-0 items-center gap-2.5">
            <BrandLogo
              alt="ZADNA"
              className="h-9 w-9 shrink-0 rounded-btn bg-cream/95 p-0.5"
            />
            <div className="min-w-0">
              <p className="truncate font-sora text-sm font-bold text-cream">
                <Ltr>ZADNA</Ltr> <span className="font-arabic">| زادنا</span>
              </p>
              <p className="truncate text-[11px] text-cream/80">{t('delivery.title')}</p>
            </div>
          </div>

          <div className="relative z-10 flex shrink-0 items-center gap-2">
            <NotificationCenter tone="dark" />
            <button
              type="button"
              onClick={handleToggleLang}
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-btn bg-cream/15 px-3 text-xs font-semibold text-cream hover:bg-cream/25"
            >
              <Globe className="h-4 w-4" strokeWidth={1.75} />
              <span>{lang === 'fr' ? t('common.switchToAr') : t('common.switchToFr')}</span>
            </button>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 space-y-4 px-4 pb-24 pt-4">
          <Outlet />
        </main>

        <nav
          aria-label={t('delivery.title')}
          className="fixed bottom-0 start-1/2 z-30 grid w-full max-w-md -translate-x-1/2 rtl:translate-x-1/2 grid-cols-2 border-t border-olive/15 bg-white shadow-sticky"
        >
          <NavLink
            to="/delivery"
            end
            className={({ isActive }) =>
              cn(
                'flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors',
                isActive ? 'text-olive' : 'text-charcoal/60',
              )
            }
          >
            <Truck className="h-5 w-5" strokeWidth={1.75} />
            <span>{t('delivery.navHome')}</span>
          </NavLink>
          <NavLink
            to="/delivery/profile"
            className={({ isActive }) =>
              cn(
                'flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors',
                isActive ? 'text-olive' : 'text-charcoal/60',
              )
            }
          >
            <User className="h-5 w-5" strokeWidth={1.75} />
            <span>{t('delivery.navProfile')}</span>
          </NavLink>
        </nav>
      </div>
    </div>
  );
}
