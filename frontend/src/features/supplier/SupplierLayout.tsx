import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  BadgeCheck,
  ClipboardList,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Sprout,
  Truck,
  X,
} from 'lucide-react';
import { useAuthStore } from '@/features/auth/authStore';
import { Ltr } from '@/components/ui/Ltr';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { NotificationCenter } from '@/components/ui/NotificationCenter';
import { HeritageBackground } from '@/components/ui/HeritageBackground';
import { cn } from '@/lib/cn';
import { hasFeature } from '@/lib/env';
import type { SupportedLang } from '@/lib/format';

export function SupplierLayout() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const profile = user?.supplier_profile ?? null;
  const isVerified = Boolean(profile?.is_verified);
  const farmName =
    lang === 'ar'
      ? profile?.farm_name_ar || profile?.farm_name_fr || user?.full_name || ''
      : profile?.farm_name_fr || profile?.farm_name_ar || user?.full_name || '';

  const navItems = [
    {
      to: '/supplier',
      end: true,
      label: t('supplier.navDashboard'),
      icon: <LayoutDashboard className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
    },
    {
      to: '/supplier/products',
      end: false,
      label: t('supplier.navProducts'),
      icon: <Package className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
    },
    {
      to: '/supplier/sub-orders',
      end: false,
      label: t('supplier.navSubOrders'),
      icon: <ClipboardList className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
    },
    ...(hasFeature('s13b')
      ? [
          {
            to: '/supplier/supplies',
            end: false,
            label: t('supplier.navSupplies'),
            icon: <Truck className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
          },
        ]
      : []),
    {
      to: '/supplier/profile',
      end: false,
      label: t('supplier.navProfile'),
      icon: <Sprout className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
    },
  ];

  const handleToggleLang = () => {
    void i18n.changeLanguage(lang === 'fr' ? 'ar' : 'fr');
  };

  const handleLogout = () => {
    clearSession();
    navigate('/login', { replace: true });
  };

  const renderSidebarContent = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col bg-olive text-cream">
      <div className="flex items-center justify-between gap-2 border-b border-cream/15 px-5 py-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo
            alt="ZADNA"
            className="h-9 w-9 shrink-0 rounded-btn bg-cream/95 p-0.5"
          />
          <div className="min-w-0">
            <p className="truncate font-sora text-sm font-bold text-cream">
              <Ltr>ZADNA</Ltr> <span className="font-arabic">| زادنا</span>
            </p>
            <p className="truncate text-[11px] text-cream/75">{t('supplier.title')}</p>
          </div>
        </div>
        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-btn text-cream/80 hover:bg-cream/10 lg:hidden"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        )}
      </div>

      <div className="px-4 py-4">
        <div className="rounded-btn bg-cream/10 p-3">
          <p className="truncate text-xs font-semibold text-cream">{farmName}</p>
          <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-cream/90">
            {isVerified ? (
              <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-green" strokeWidth={2} />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber" strokeWidth={2} />
            )}
            <span>{isVerified ? t('supplier.verifiedBadge') : t('supplier.unverifiedBadge')}</span>
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3" aria-label={t('supplier.navMenu')}>
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-btn px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-cream text-olive shadow-rest'
                  : 'text-cream/85 hover:bg-cream/10 hover:text-cream',
              )
            }
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="relative overflow-hidden border-t border-cream/15 p-3">
        <HeritageBackground motif="olive-branch" className="absolute -bottom-5 end-1 h-20 w-20" />
        <button
          type="button"
          onClick={handleLogout}
          className="relative z-10 flex w-full items-center gap-2.5 rounded-btn px-3 py-2.5 text-sm font-medium text-cream/90 transition-colors hover:bg-cream/10 hover:text-cream"
        >
          <LogOut className="h-4 w-4 shrink-0 rtl:rotate-180" strokeWidth={1.75} />
          <span>{t('auth.logout')}</span>
        </button>
        <p className="relative z-10 mt-2 px-3 text-[11px] font-arabic text-cream/65">
          {t('common.slogan')}
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-cream text-charcoal lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-charcoal/45"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-64 max-w-[85vw] shadow-overlay">
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-olive/10 bg-white px-4 py-3 shadow-sticky sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t('supplier.navMenu')}
              className="flex h-10 w-10 items-center justify-center rounded-btn border border-olive/15 text-olive hover:bg-cream lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.75} />
            </button>
            <div className="min-w-0">
              <p className="truncate font-sora text-sm font-bold text-charcoal sm:text-base">
                {farmName}
              </p>
              <p className="hidden truncate text-xs text-charcoal/65 sm:block">
                {t('supplier.subtitle')}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <NotificationCenter />
            <span
              className={cn(
                'hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold text-charcoal sm:inline-flex',
                isVerified ? 'border-green/30 bg-green/15' : 'border-amber/35 bg-amber/15',
              )}
            >
              {isVerified ? (
                <BadgeCheck className="h-3.5 w-3.5 text-green" strokeWidth={2} />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 text-amber" strokeWidth={2} />
              )}
              <span>
                {isVerified ? t('supplier.verifiedBadge') : t('supplier.unverifiedBadge')}
              </span>
            </span>

            <button
              type="button"
              onClick={handleToggleLang}
              className="zadna-btn-motion inline-flex min-h-[38px] items-center gap-1.5 rounded-btn border border-olive/15 bg-white px-3 py-1.5 text-xs font-semibold text-olive shadow-rest hover:border-olive/35"
            >
              <Globe className="h-4 w-4" strokeWidth={1.75} />
              <span>{lang === 'fr' ? t('common.switchToAr') : t('common.switchToFr')}</span>
            </button>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6"
        >
          {!isVerified && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-card-compact border border-amber/40 bg-amber/15 p-4 text-charcoal"
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber" strokeWidth={1.75} />
              <div className="min-w-0">
                <p className="text-sm font-bold text-charcoal">
                  {t('supplier.unverifiedBannerTitle')}
                </p>
                <p className="mt-0.5 text-xs text-charcoal/80">
                  {t('supplier.unverifiedBannerBody')}
                </p>
              </div>
            </div>
          )}

          <Outlet />
        </main>
      </div>
    </div>
  );
}
