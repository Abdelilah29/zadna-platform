import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  ChevronRight,
  Globe,
  Layers,
  LogIn,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  Warehouse,
  Building2,
} from 'lucide-react';
import { Ltr } from '@/components/ui/Ltr';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { HERITAGE_ARTWORKS } from '@/components/ui/HeritageBackground';
import { env, hasFeature, type FeatureBlock } from '@/lib/env';
import { formatAlgiersDate, formatDzd, type SupportedLang } from '@/lib/format';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/features/auth/authStore';

const COLOR_TOKENS = [
  { name: 'olive', hex: '#354F32', className: 'bg-olive text-cream' },
  { name: 'green', hex: '#6B8E45', className: 'bg-green text-white' },
  { name: 'cream', hex: '#F7F4E9', className: 'bg-cream text-charcoal border border-olive/15' },
  { name: 'white', hex: '#FFFFFF', className: 'bg-white text-charcoal border border-olive/15' },
  { name: 'earth', hex: '#A4774E', className: 'bg-earth text-white' },
  { name: 'terracotta', hex: '#C85A32', className: 'bg-terracotta text-white' },
  { name: 'amber', hex: '#D9A21B', className: 'bg-amber text-charcoal' },
  { name: 'blueslate', hex: '#4A6A82', className: 'bg-blueslate text-white' },
  { name: 'charcoal', hex: '#252A24', className: 'bg-charcoal text-cream' },
] as const;

const FEATURE_BLOCKS: readonly FeatureBlock[] = ['s13a', 's13b', 's13c', 's13d'];

const AREA_LINKS = [
  { key: 'storefront', to: '/', icon: ShoppingBag },
  { key: 'supplier', to: '/supplier', icon: Store },
  { key: 'warehouse', to: '/warehouse', icon: Warehouse },
  { key: 'rdc', to: '/rdc', icon: Building2 },
  { key: 'delivery', to: '/delivery', icon: Truck },
  { key: 'admin', to: '/admin', icon: ShieldCheck },
] as const;

export function P0FoundationPage() {
  const { t, i18n } = useTranslation();
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);

  const toggleLanguage = () => {
    void i18n.changeLanguage(lang === 'fr' ? 'ar' : 'fr');
  };

  return (
    <div className="min-h-screen bg-cream text-charcoal">
      {/* Top sticky header styled after ui-figma/ */}
      <header className="sticky top-0 z-20 border-b border-olive/10 bg-white/95 shadow-sticky backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-page items-center justify-between gap-4 px-4 md:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo
              alt="ZADNA"
              className="h-9 w-9 shrink-0 rounded-btn border border-olive/10"
            />
            <div className="leading-tight">
              <div className="font-sora text-sm font-bold text-olive">
                <Ltr>ZADNA</Ltr> <span className="font-arabic font-semibold">| زادنا</span>
              </div>
              <div className="text-xs text-charcoal/70">{t('common.phaseLabel')}</div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden items-center gap-1.5 rounded-full bg-green/15 px-3 py-1 text-xs font-medium text-charcoal sm:inline-flex">
              <CheckCircle2 className="h-3.5 w-3.5 text-green" strokeWidth={1.75} />
              <span>{env.useMocks ? t('p0.mocksActive') : t('p0.mocksOff')}</span>
            </span>

            <Link
              to="/dev/components"
              className="zadna-btn-motion hidden min-h-[40px] items-center rounded-btn border border-olive/20 bg-cream px-3 py-2 text-xs font-semibold text-olive hover:border-olive/40 sm:inline-flex"
            >
              <Ltr>/dev/components</Ltr>
            </Link>

            {user ? (
              <button
                type="button"
                onClick={clearSession}
                className="zadna-btn-motion inline-flex min-h-[40px] items-center gap-1.5 rounded-btn border border-olive/20 bg-white px-3 py-2 text-xs font-semibold text-charcoal hover:border-olive/40"
              >
                <span>
                  {user.full_name} ({t('auth.logout')})
                </span>
              </button>
            ) : (
              <Link
                to="/login"
                className="zadna-btn-motion inline-flex min-h-[40px] items-center gap-1.5 rounded-btn border border-olive/20 bg-white px-3 py-2 text-xs font-semibold text-olive hover:border-olive/40"
              >
                <LogIn className="h-4 w-4" strokeWidth={1.75} />
                <span>{t('auth.loginTitle')}</span>
              </Link>
            )}

            <button
              type="button"
              onClick={toggleLanguage}
              className="zadna-btn-motion inline-flex min-h-[40px] items-center gap-2 rounded-btn bg-olive px-3.5 py-2 text-xs font-semibold text-cream shadow-rest hover:bg-olive/90"
              aria-label={t('common.languageToggle')}
            >
              <Globe className="h-4 w-4" strokeWidth={1.75} />
              <span>{lang === 'fr' ? t('common.switchToAr') : t('common.switchToFr')}</span>
            </button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-page space-y-6 px-4 py-6 md:px-6 md:py-8"
      >
        {/* Hero with subtle heritage watermark (4–8% opacity, never behind body text/forms) */}
        <section className="relative overflow-hidden rounded-card bg-olive p-6 text-cream shadow-rest md:p-8">
          <img
            src="/heritage/Rosace géométrique.png"
            width={1024}
            height={1024}
            alt=""
            aria-hidden="true"
            className="heritage-layer heritage-mirror absolute -end-8 -top-8 h-64 w-64"
          />
          <img
            src="/heritage/Rameau d'olivier.png"
            width={1024}
            height={1024}
            alt=""
            aria-hidden="true"
            className="heritage-layer heritage-mirror absolute bottom-2 end-6 hidden h-28 w-44 md:block"
          />
          <div className="relative z-10 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-cream/15 px-3 py-1 text-xs font-medium text-cream">
              <Layers className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{t('common.phaseLabel')}</span>
            </span>
            <h1 className="mt-4 text-2xl font-bold text-cream md:text-4xl">{t('p0.heading')}</h1>
            <p className="mt-3 text-sm leading-relaxed text-cream/90 md:text-base">
              {t('p0.description')}
            </p>
            <p className="mt-4 font-arabic text-sm font-medium text-cream/90">
              «{t('common.slogan')}»
            </p>
          </div>
        </section>

        {/* Strict 9-color palette */}
        <section className="surface-card p-5 md:p-6">
          <h2 className="text-lg font-bold text-charcoal md:text-xl">{t('p0.tokensTitle')}</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-9">
            {COLOR_TOKENS.map((token) => (
              <div
                key={token.name}
                className="zadna-card-interactive overflow-hidden rounded-card-compact border border-olive/10 bg-white shadow-rest"
              >
                <div
                  className={cn('flex h-16 items-end p-2.5 text-xs font-semibold', token.className)}
                >
                  <Ltr>{token.name}</Ltr>
                </div>
                <div className="p-2 text-xs font-medium text-charcoal">
                  <Ltr>{token.hex}</Ltr>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Typography, LTR isolation & formats */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="surface-card p-5 md:p-6">
            <h2 className="text-lg font-bold text-charcoal md:text-xl">
              {t('p0.typographyTitle')}
            </h2>
            <p className="mt-1 text-xs text-charcoal/70">{t('p0.ltrNote')}</p>

            <dl className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-card-compact border border-olive/10 bg-cream/60 px-4 py-3">
                <dt className="text-sm text-charcoal/80">{t('p0.samplePriceLabel')}</dt>
                <dd className="font-sora text-lg font-bold text-olive">
                  <Ltr>{formatDzd('148600000.00', lang)}</Ltr>
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-card-compact border border-olive/10 bg-cream/60 px-4 py-3">
                <dt className="text-sm text-charcoal/80">{t('p0.sampleOrderLabel')}</dt>
                <dd className="flex items-center gap-2 font-sora text-sm font-bold text-charcoal">
                  <Ltr>ZDN-000123</Ltr>
                  <span className="rounded-md bg-amber/20 px-2 py-0.5 text-charcoal">
                    <Ltr>7K2P9X</Ltr>
                  </span>
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-card-compact border border-olive/10 bg-cream/60 px-4 py-3">
                <dt className="text-sm text-charcoal/80">{t('p0.sampleDateLabel')}</dt>
                <dd className="text-sm font-medium text-charcoal">
                  <Ltr>{formatAlgiersDate('2026-12-20T10:15:00Z', lang)}</Ltr>
                </dd>
              </div>
            </dl>
          </section>

          <section className="surface-card p-5 md:p-6">
            <h2 className="text-lg font-bold text-charcoal md:text-xl">{t('p0.featuresTitle')}</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {FEATURE_BLOCKS.map((block) => {
                const enabled = hasFeature(block);
                return (
                  <div
                    key={block}
                    className="flex items-center justify-between rounded-card-compact border border-olive/10 bg-cream/50 px-4 py-3"
                  >
                    <span className="font-sora text-sm font-semibold uppercase text-charcoal">
                      <Ltr>{block}</Ltr>
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium text-charcoal',
                        enabled ? 'bg-green/20' : 'bg-terracotta/15',
                      )}
                    >
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full',
                          enabled ? 'bg-green' : 'bg-terracotta',
                        )}
                      />
                      <span>{enabled ? t('p0.enabled') : t('p0.disabled')}</span>
                    </span>
                  </div>
                );
              })}
            </div>

            <h3 className="mt-5 text-sm font-semibold text-charcoal">{t('p0.shadowsTitle')}</h3>
            <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-btn border border-olive/10 bg-white px-3 py-2 text-center text-xs shadow-rest">
                <Ltr>rest</Ltr>
              </div>
              <div className="rounded-btn border border-olive/10 bg-white px-3 py-2 text-center text-xs shadow-hover">
                <Ltr>hover</Ltr>
              </div>
              <div className="rounded-btn border border-olive/10 bg-white px-3 py-2 text-center text-xs shadow-sticky">
                <Ltr>sticky</Ltr>
              </div>
              <div className="rounded-btn border border-olive/10 bg-white px-3 py-2 text-center text-xs shadow-overlay">
                <Ltr>overlay</Ltr>
              </div>
            </div>
          </section>
        </div>

        {/* 6 lazy-loaded areas */}
        <section className="surface-card p-5 md:p-6">
          <h2 className="text-lg font-bold text-charcoal md:text-xl">{t('p0.routesTitle')}</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {AREA_LINKS.map(({ key, to, icon: Icon }) => (
              <Link
                key={key}
                to={to}
                className="zadna-card-interactive flex items-center justify-between gap-3 rounded-card-compact border border-olive/10 bg-white p-4 shadow-rest"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-olive/10 text-olive">
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-charcoal">
                      {t(`${key}.title`)}
                    </div>
                    <div className="truncate text-xs text-charcoal/70">
                      <Ltr>{to}</Ltr>
                    </div>
                  </div>
                </div>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-olive rtl:rotate-180"
                  strokeWidth={1.75}
                />
              </Link>
            ))}
          </div>
        </section>

        {/* Heritage SVGs preview */}
        <section className="surface-card p-5 md:p-6">
          <h2 className="text-lg font-bold text-charcoal md:text-xl">{t('p0.heritageTitle')}</h2>
          <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
            {HERITAGE_ARTWORKS.map((artwork) => (
              <div
                key={artwork.name}
                className="flex flex-col items-center justify-center rounded-card-compact border border-olive/10 bg-cream/60 p-3"
              >
                <img
                  src={artwork.src}
                  width={1024}
                  height={1024}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-12 w-12 object-contain opacity-60"
                />
                <span className="mt-2 truncate text-[11px] text-charcoal/70">
                  {artwork.name}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="relative mt-8 overflow-hidden border-t border-olive/10 bg-white">
        <img
          src="/heritage/Palmier & dunes du Sahara.png"
          width={1024}
          height={1024}
          alt=""
          aria-hidden="true"
          className="heritage-layer heritage-mirror absolute -bottom-2 end-4 h-24 w-24"
        />
        <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-charcoal/70 md:px-6">
          <span className="font-sora font-semibold text-olive">
            <Ltr>ZADNA</Ltr> <span className="font-arabic">| زادنا</span>
          </span>
          <span className="font-arabic text-charcoal/80">«{t('common.slogan')}»</span>
        </div>
      </footer>
    </div>
  );
}
