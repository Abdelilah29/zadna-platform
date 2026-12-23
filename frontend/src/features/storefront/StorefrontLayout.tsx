import { useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ChevronDown,
  Globe,
  Grid2x2,
  Home,
  LogIn,
  LogOut,
  MapPin,
  Package,
  Search,
  ShoppingBasket,
  User as UserIcon,
} from 'lucide-react';
import { getWilayas } from '@/api/reference';
import { queryKeys } from '@/api/queryKeys';
import { HeritageBackground } from '@/components/ui/HeritageBackground';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import {
  useAuthStore,
  getCustomerNavigationMode,
  getHomePathForRole,
} from '@/features/auth/authStore';
import { CartDrawer } from '@/features/storefront/CartDrawer';
import { WilayaPickerModal } from '@/features/storefront/WilayaPickerModal';
import { useCartUiStore } from '@/features/storefront/cartUiStore';
import { useWilayaStore } from '@/features/storefront/wilayaStore';
import { cn } from '@/lib/cn';
import type { SupportedLang } from '@/lib/format';

function StorefrontNavLinks({
  compact = false,
  showOrders,
}: {
  compact?: boolean;
  showOrders: boolean;
}) {
  const { t } = useTranslation();
  const linkClassName = ({ isActive }: { isActive: boolean }) =>
    cn(
      'rounded-btn font-medium transition',
      compact ? 'px-3 py-1.5 text-xs' : 'px-3 py-1.5 text-sm',
      isActive ? 'bg-olive/10 text-olive' : 'text-charcoal/75 hover:text-olive',
    );

  return (
    <>
      <NavLink to="/" end className={linkClassName}>
        {t('storefront.navHome')}
      </NavLink>
      <NavLink to="/produits" className={linkClassName}>
        {t('storefront.navCatalog')}
      </NavLink>
      {showOrders && (
        <NavLink to="/commandes" className={linkClassName}>
          {t('storefront.navOrders')}
        </NavLink>
      )}
    </>
  );
}

export function StorefrontLayout() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const wilayaCode = useWilayaStore((s) => s.wilayaCode);
  const setPickerOpen = useWilayaStore((s) => s.setPickerOpen);
  const user = useAuthStore((s) => s.user);
  const customerNavigationMode = getCustomerNavigationMode(user);
  const isMobileAppCustomer = customerNavigationMode === 'mobile-app';
  const isWebCustomer = customerNavigationMode === 'web';
  const clearSession = useAuthStore((s) => s.clearSession);
  const pushToast = useToastStore((s) => s.push);
  const setCartOpen = useCartUiStore((s) => s.setOpen);

  const [searchQuery, setSearchQuery] = useState('');

  const { data: wilayas = [] } = useQuery({
    queryKey: queryKeys.wilayas,
    queryFn: getWilayas,
    staleTime: 300_000,
  });

  const currentWilaya = wilayas.find((w) => w.code === wilayaCode);
  const wilayaLabel = currentWilaya
    ? `${lang === 'ar' ? currentWilaya.name_ar : currentWilaya.name_fr} · ${String(currentWilaya.code).padStart(2, '0')}`
    : `Wilaya ${wilayaCode}`;

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    navigate(trimmed ? `/produits?q=${encodeURIComponent(trimmed)}` : '/produits');
  };

  const toggleLanguage = () => {
    void i18n.changeLanguage(lang === 'fr' ? 'ar' : 'fr');
  };

  const openCart = () => {
    if (!user) {
      navigate('/login', { state: { from: { pathname: '/' } } });
      return;
    }
    if (user.role !== 'CUSTOMER') {
      pushToast({ tone: 'error', title: t('errors.FORBIDDEN') });
      return;
    }
    setCartOpen(true);
  };

  return (
    <div
      data-area="storefront"
      data-customer-navigation={customerNavigationMode ?? undefined}
      className={cn(
        'flex min-h-screen flex-col bg-cream',
        isMobileAppCustomer ? 'pb-20' : 'pb-20 md:pb-0',
      )}
    >
      {/* Sticky Navbar (Mobile 390 & Desktop 1440) */}
      <header className="sticky top-0 z-30 border-b border-olive/10 bg-white/95 shadow-sticky backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-page items-center justify-between gap-2 px-4 md:gap-4 md:px-6">
          <div className="flex items-center gap-2 sm:gap-3">
            <Link to="/" className="flex items-center gap-2">
              <img
                src="/icons/zadna-mark.svg"
                alt="ZADNA"
                className="h-9 w-9 shrink-0 rounded-btn border border-olive/10"
              />
              <span className="hidden font-sora text-base font-bold text-olive sm:inline">
                <Ltr>ZADNA</Ltr> <span className="font-arabic font-semibold">| زادنا</span>
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="zadna-btn-motion inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-green/35 bg-green/15 px-3 py-1.5 text-xs font-semibold text-charcoal hover:border-olive/40"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-olive" strokeWidth={1.75} />
              <span className="max-w-[130px] truncate sm:max-w-[180px]">{wilayaLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-olive" strokeWidth={1.75} />
            </button>
          </div>

          {/* Desktop Search */}
          <form onSubmit={handleSearchSubmit} className="hidden max-w-md flex-1 md:block">
            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/50"
                strokeWidth={1.75}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('storefront.searchPlaceholder')}
                className="w-full rounded-full border border-olive/15 bg-cream/60 py-2 pe-4 ps-10 text-sm text-charcoal focus:border-olive focus:bg-white"
              />
            </div>
          </form>

          <div className="flex items-center gap-2">
            {!isMobileAppCustomer && (
              <nav
                aria-label={t('storefront.navWebsite')}
                className="hidden items-center gap-1 lg:flex"
              >
                <StorefrontNavLinks showOrders={user?.role === 'CUSTOMER'} />
              </nav>
            )}

            <button
              type="button"
              onClick={toggleLanguage}
              className="zadna-btn-motion inline-flex min-h-[38px] items-center gap-1.5 rounded-btn border border-olive/15 bg-cream px-2.5 py-1.5 text-xs font-semibold text-olive hover:border-olive/35"
              aria-label={t('common.languageToggle')}
            >
              <Globe className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{lang === 'fr' ? 'AR' : 'FR'}</span>
            </button>

            {user ? (
              <div className="hidden items-center gap-1.5 sm:flex">
                {user.role !== 'CUSTOMER' && (
                  <Link
                    to={getHomePathForRole(user.role)}
                    className="rounded-btn border border-olive/20 bg-white px-2.5 py-1.5 text-xs font-semibold text-olive hover:bg-cream"
                  >
                    {user.role}
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    clearSession();
                    navigate('/login', { replace: true });
                  }}
                  title={t('auth.logout')}
                  className="flex h-9 w-9 items-center justify-center rounded-btn border border-olive/15 bg-white text-charcoal hover:border-olive/40"
                >
                  <LogOut className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="zadna-btn-motion hidden min-h-[38px] items-center gap-1.5 rounded-btn border border-olive/20 bg-white px-3 py-1.5 text-xs font-semibold text-olive hover:border-olive/40 sm:inline-flex"
              >
                <LogIn className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{t('auth.loginTitle')}</span>
              </Link>
            )}

            <button
              type="button"
              onClick={openCart}
              aria-label={t('storefront.cartTitle')}
              className="zadna-btn-motion relative flex h-10 w-10 items-center justify-center rounded-btn bg-olive text-cream shadow-rest hover:bg-olive/90"
            >
              <ShoppingBasket className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <form
          onSubmit={handleSearchSubmit}
          className="border-t border-olive/10 px-4 py-2.5 md:hidden"
        >
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/50"
              strokeWidth={1.75}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('storefront.searchPlaceholder')}
              className="w-full rounded-full border border-olive/15 bg-cream/60 py-2 pe-4 ps-10 text-sm text-charcoal focus:border-olive focus:bg-white"
            />
          </div>
        </form>

        {isWebCustomer && (
          <nav
            aria-label={t('storefront.navWebsite')}
            className="border-t border-olive/10 px-3 py-2 lg:hidden"
          >
            <div className="mx-auto flex max-w-page items-center justify-center gap-2">
              <StorefrontNavLinks compact showOrders />
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-page flex-1 px-4 py-5 md:px-6 md:py-7">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="relative mt-10 overflow-hidden border-t border-olive/10 bg-white">
        <HeritageBackground motif="date-branch" className="absolute -bottom-2 end-4 h-24 w-24" />
        <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-charcoal/75 md:px-6">
          <div className="flex items-center gap-3">
            <span className="font-sora font-bold text-olive">
              <Ltr>ZADNA</Ltr> <span className="font-arabic">| زادنا</span>
            </span>
            <Link
              to="/dev/components"
              className="text-charcoal/60 hover:text-olive hover:underline"
            >
              <Ltr>/dev/components</Ltr>
            </Link>
          </div>
          <span className="font-arabic text-sm text-charcoal/85">«{t('common.slogan')}»</span>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (< 768px) */}
      {!isWebCustomer && (
        <nav
          aria-label={t('storefront.navMobile')}
          className={cn(
            'fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-olive/10 bg-white/95 px-2 shadow-sticky backdrop-blur-sm',
            !isMobileAppCustomer && 'md:hidden',
          )}
        >
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn(
                'flex min-w-[56px] flex-col items-center gap-0.5 py-1 text-[11px] font-medium',
                isActive ? 'text-olive' : 'text-charcoal/65',
              )
            }
          >
            <Home className="h-5 w-5" strokeWidth={1.75} />
            <span>{t('storefront.navHome')}</span>
          </NavLink>

          <NavLink
            to="/produits"
            className={({ isActive }) =>
              cn(
                'flex min-w-[56px] flex-col items-center gap-0.5 py-1 text-[11px] font-medium',
                isActive ? 'text-olive' : 'text-charcoal/65',
              )
            }
          >
            <Grid2x2 className="h-5 w-5" strokeWidth={1.75} />
            <span>{t('storefront.navCatalog')}</span>
          </NavLink>

          {user?.role === 'CUSTOMER' ? (
            <NavLink
              to="/commandes"
              className={({ isActive }) =>
                cn(
                  'flex min-w-[56px] flex-col items-center gap-0.5 py-1 text-[11px] font-medium',
                  isActive ? 'text-olive' : 'text-charcoal/65',
                )
              }
            >
              <Package className="h-5 w-5" strokeWidth={1.75} />
              <span>{t('storefront.navOrders')}</span>
            </NavLink>
          ) : !user ? (
            <Link
              to="/login"
              state={{ from: { pathname: '/commandes' } }}
              className="flex min-w-[56px] flex-col items-center gap-0.5 py-1 text-[11px] font-medium text-charcoal/65"
            >
              <Package className="h-5 w-5" strokeWidth={1.75} />
              <span>{t('storefront.navOrders')}</span>
            </Link>
          ) : null}

          <Link
            to={user ? getHomePathForRole(user.role) : '/login'}
            className="flex min-w-[56px] flex-col items-center gap-0.5 py-1 text-[11px] font-medium text-charcoal/65"
          >
            <UserIcon className="h-5 w-5" strokeWidth={1.75} />
            <span>{t('storefront.navProfile')}</span>
          </Link>
        </nav>
      )}

      <WilayaPickerModal />
      <CartDrawer />
    </div>
  );
}
