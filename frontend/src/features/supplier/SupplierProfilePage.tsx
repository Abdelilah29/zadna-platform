import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, BadgeCheck, Mail, MapPin, Phone, Sprout, User } from 'lucide-react';
import { getWilayas } from '@/api/reference';
import { queryKeys } from '@/api/queryKeys';
import { useAuthStore } from '@/features/auth/authStore';
import { Ltr } from '@/components/ui/Ltr';
import { cn } from '@/lib/cn';
import type { SupportedLang } from '@/lib/format';

export function SupplierProfilePage() {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const wilayasQuery = useQuery({
    queryKey: queryKeys.wilayas,
    queryFn: getWilayas,
  });

  const profile = user?.supplier_profile ?? null;
  const wilaya = wilayasQuery.data?.find((w) => w.code === profile?.wilaya_code);
  const isVerified = Boolean(profile?.is_verified);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">{t('supplier.profileTitle')}</h1>
        <p className="mt-1 text-sm text-charcoal/70">{t('supplier.profileSubtitle')}</p>
      </div>

      <div className="rounded-card-compact border border-olive/15 bg-cream/60 p-4 text-xs text-charcoal/80">
        {t('supplier.profileReadOnlyNote')}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Account contact */}
        <section className="surface-card space-y-4 p-6">
          <div className="flex items-center gap-2.5 border-b border-olive/10 pb-3">
            <User className="h-5 w-5 text-olive" strokeWidth={1.75} />
            <h2 className="text-base font-bold text-charcoal">{t('supplier.profileContact')}</h2>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-charcoal/70">{t('auth.fullName')}</dt>
              <dd className="font-semibold text-charcoal">{user?.full_name ?? '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="inline-flex items-center gap-1.5 text-charcoal/70">
                <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
                {t('auth.email')}
              </dt>
              <dd className="font-medium text-charcoal">
                <Ltr>{user?.email ?? '—'}</Ltr>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="inline-flex items-center gap-1.5 text-charcoal/70">
                <Phone className="h-3.5 w-3.5" strokeWidth={1.75} />
                {t('auth.phone')}
              </dt>
              <dd className="font-medium text-charcoal">
                <Ltr>{user?.phone ?? '—'}</Ltr>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-charcoal/70">{t('supplier.profileVerification')}</dt>
              <dd>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold text-charcoal',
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
              </dd>
            </div>
          </dl>
        </section>

        {/* Farm info */}
        <section className="surface-card space-y-4 p-6">
          <div className="flex items-center gap-2.5 border-b border-olive/10 pb-3">
            <Sprout className="h-5 w-5 text-olive" strokeWidth={1.75} />
            <h2 className="text-base font-bold text-charcoal">{t('supplier.profileFarm')}</h2>
          </div>

          {profile ? (
            <dl className="space-y-3 text-sm">
              {profile.logo_url && (
                <div className="flex items-center justify-between gap-4">
                  <img
                    src={profile.logo_url}
                    width={1024}
                    height={1024}
                    alt={profile.farm_name_fr}
                    className="h-14 w-14 rounded-btn border border-olive/15 object-cover"
                  />
                </div>
              )}
              <div>
                <dt className="text-xs text-charcoal/65">{t('supplier.profileFarmNameFr')}</dt>
                <dd className="mt-0.5 font-semibold text-charcoal">{profile.farm_name_fr}</dd>
              </div>
              <div>
                <dt className="text-xs text-charcoal/65">{t('supplier.profileFarmNameAr')}</dt>
                <dd className="mt-0.5 font-arabic font-semibold text-charcoal" dir="rtl">
                  {profile.farm_name_ar}
                </dd>
              </div>
              <div>
                <dt className="inline-flex items-center gap-1 text-xs text-charcoal/65">
                  <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {t('supplier.profileWilaya')}
                </dt>
                <dd className="mt-0.5 font-medium text-charcoal">
                  {wilaya
                    ? `${wilaya.code} — ${lang === 'ar' ? wilaya.name_ar : wilaya.name_fr}`
                    : profile.wilaya_code}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-charcoal/65">{t('supplier.profileAddress')}</dt>
                <dd className="mt-0.5 text-charcoal">{profile.address}</dd>
              </div>
              <div>
                <dt className="text-xs text-charcoal/65">{t('supplier.profileDescFr')}</dt>
                <dd className="mt-0.5 text-charcoal/85">{profile.description_fr}</dd>
              </div>
              <div>
                <dt className="text-xs text-charcoal/65">{t('supplier.profileDescAr')}</dt>
                <dd className="mt-0.5 font-arabic text-charcoal/85" dir="rtl">
                  {profile.description_ar}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-charcoal/70">—</p>
          )}
        </section>
      </div>
    </div>
  );
}
