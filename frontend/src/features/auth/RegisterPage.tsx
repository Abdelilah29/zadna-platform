import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Globe, Loader2, UserPlus } from 'lucide-react';
import { register as registerAccount } from '@/api/auth';
import { getWilayas } from '@/api/reference';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { getHomePathForRole, useAuthStore } from '@/features/auth/authStore';
import { Ltr } from '@/components/ui/Ltr';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { CloudinaryImageUpload } from '@/components/ui/CloudinaryImageUpload';
import type { SupportedLang } from '@/lib/format';
import { cn } from '@/lib/cn';

const registerSchema = z
  .object({
    role: z.enum(['CUSTOMER', 'SUPPLIER']),
    full_name: z.string().min(2),
    email: z.string().email(),
    phone: z.string().min(9).max(20),
    password: z.string().min(8),
    farm_name_fr: z.string().optional(),
    farm_name_ar: z.string().optional(),
    wilaya_code: z.coerce.number().int().min(1).max(58).optional(),
    address: z.string().optional(),
    description_fr: z.string().optional(),
    description_ar: z.string().optional(),
    logo_url: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'SUPPLIER') {
      const requiredFields: Array<keyof typeof data> = [
        'farm_name_fr',
        'farm_name_ar',
        'address',
        'description_fr',
        'description_ar',
      ];
      for (const field of requiredFields) {
        if (!String(data[field] ?? '').trim()) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: 'Required' });
        }
      }
      if (!data.wilaya_code) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['wilaya_code'], message: 'Required' });
      }
    }
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const [serverError, setServerError] = useState<{
    message: string;
    requestId: string | null;
  } | null>(null);

  const { data: wilayas = [] } = useQuery({
    queryKey: queryKeys.wilayas,
    queryFn: getWilayas,
  });

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: 'CUSTOMER',
      full_name: '',
      email: '',
      phone: '',
      password: '',
      wilaya_code: 16,
    },
  });

  const selectedRole = watch('role');

  const toggleLanguage = () => {
    void i18n.changeLanguage(lang === 'fr' ? 'ar' : 'fr');
  };

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const res = await registerAccount({
        full_name: values.full_name.trim(),
        email: values.email.trim(),
        phone: values.phone.trim(),
        password: values.password,
        role: values.role,
        preferred_lang: lang,
        supplier_profile:
          values.role === 'SUPPLIER'
            ? {
                farm_name_fr: (values.farm_name_fr ?? '').trim(),
                farm_name_ar: (values.farm_name_ar ?? '').trim(),
                wilaya_code: values.wilaya_code ?? 16,
                address: (values.address ?? '').trim(),
                description_fr: (values.description_fr ?? '').trim(),
                description_ar: (values.description_ar ?? '').trim(),
                logo_url: values.logo_url?.trim() ? values.logo_url.trim() : null,
              }
            : null,
      });
      setSession(res.access_token, res.user);
      navigate(getHomePathForRole(res.user.role), { replace: true });
    } catch (err) {
      setServerError({
        message: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    }
  };

  return (
    <main id="main-content" tabIndex={-1} className="relative min-h-screen bg-cream px-4 py-10">
      <div className="mx-auto w-full max-w-xl space-y-5">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center">
            <BrandLogo variant="wordmark" className="h-12 w-24 sm:w-32" alt="ZADNA | زادنا" />
          </Link>

          <button
            type="button"
            onClick={toggleLanguage}
            className="zadna-btn-motion inline-flex min-h-[40px] items-center gap-1.5 rounded-btn border border-olive/15 bg-white px-3 py-1.5 text-xs font-semibold text-olive shadow-rest hover:border-olive/30"
          >
            <Globe className="h-4 w-4" strokeWidth={1.75} />
            <span>{lang === 'fr' ? t('common.switchToAr') : t('common.switchToFr')}</span>
          </button>
        </div>

        <div className="surface-card p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-charcoal">{t('auth.registerTitle')}</h1>
          <p className="mt-1 text-sm text-charcoal/70">{t('auth.registerSubtitle')}</p>

          <div className="mt-5 grid grid-cols-2 gap-2 rounded-btn bg-cream p-1">
            {(['CUSTOMER', 'SUPPLIER'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setValue('role', r)}
                className={cn(
                  'min-h-[40px] rounded-btn px-3 py-2 text-sm font-semibold transition',
                  selectedRole === r
                    ? 'bg-olive text-cream shadow-rest'
                    : 'text-charcoal/75 hover:text-charcoal',
                )}
              >
                {r === 'CUSTOMER' ? t('auth.roleCustomer') : t('auth.roleSupplier')}
              </button>
            ))}
          </div>

          {serverError && (
            <div
              role="alert"
              className="mt-4 rounded-btn border border-terracotta/30 bg-terracotta/10 p-3 text-sm text-charcoal"
            >
              <div className="flex items-start gap-2">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-terracotta"
                  strokeWidth={1.75}
                />
                <div>
                  <p className="font-medium">{serverError.message}</p>
                  {serverError.requestId && (
                    <p className="mt-1 text-xs text-charcoal/70">
                      {t('errors.requestIdLabel')}: <Ltr>{serverError.requestId}</Ltr>
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="register-full-name"
                  className="block text-sm font-medium text-charcoal"
                >
                  {t('auth.fullName')}
                </label>
                <input
                  id="register-full-name"
                  type="text"
                  autoComplete="name"
                  {...register('full_name')}
                  className="mt-1.5 block w-full rounded-btn border border-olive/20 bg-white px-3.5 py-2.5 text-sm"
                />
                {errors.full_name && (
                  <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                )}
              </div>

              <div>
                <label htmlFor="register-phone" className="block text-sm font-medium text-charcoal">
                  {t('auth.phone')}
                </label>
                <input
                  id="register-phone"
                  type="tel"
                  autoComplete="tel"
                  dir="ltr"
                  {...register('phone')}
                  placeholder="0550123456…"
                  className="mt-1.5 block w-full rounded-btn border border-olive/20 bg-white px-3.5 py-2.5 text-sm"
                />
                {errors.phone && (
                  <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="register-email" className="block text-sm font-medium text-charcoal">
                  {t('auth.email')}
                </label>
                <input
                  id="register-email"
                  type="email"
                  autoComplete="email"
                  spellCheck={false}
                  dir="ltr"
                  {...register('email')}
                  className="mt-1.5 block w-full rounded-btn border border-olive/20 bg-white px-3.5 py-2.5 text-sm"
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="register-password"
                  className="block text-sm font-medium text-charcoal"
                >
                  {t('auth.password')}
                </label>
                <input
                  id="register-password"
                  type="password"
                  autoComplete="new-password"
                  spellCheck={false}
                  dir="ltr"
                  {...register('password')}
                  className="mt-1.5 block w-full rounded-btn border border-olive/20 bg-white px-3.5 py-2.5 text-sm"
                />
                {errors.password && (
                  <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                )}
              </div>
            </div>

            {selectedRole === 'SUPPLIER' && (
              <div className="space-y-4 rounded-card-compact border border-olive/15 bg-cream/50 p-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="supplier-farm-name-fr"
                      className="block text-sm font-medium text-charcoal"
                    >
                      {t('auth.farmNameFr')}
                    </label>
                    <input
                      id="supplier-farm-name-fr"
                      type="text"
                      autoComplete="off"
                      {...register('farm_name_fr')}
                      className="mt-1.5 block w-full rounded-btn border border-olive/20 bg-white px-3.5 py-2 text-sm"
                    />
                    {errors.farm_name_fr && (
                      <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="supplier-farm-name-ar"
                      className="block text-sm font-medium text-charcoal"
                    >
                      {t('auth.farmNameAr')}
                    </label>
                    <input
                      id="supplier-farm-name-ar"
                      type="text"
                      autoComplete="off"
                      dir="rtl"
                      {...register('farm_name_ar')}
                      className="mt-1.5 block w-full rounded-btn border border-olive/20 bg-white px-3.5 py-2 text-sm"
                    />
                    {errors.farm_name_ar && (
                      <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="supplier-wilaya"
                      className="block text-sm font-medium text-charcoal"
                    >
                      {t('auth.wilaya')}
                    </label>
                    <select
                      id="supplier-wilaya"
                      {...register('wilaya_code')}
                      className="mt-1.5 block w-full rounded-btn border border-olive/20 bg-white px-3 py-2 text-sm"
                    >
                      {wilayas.map((w) => (
                        <option key={w.code} value={w.code}>
                          {w.code} - {lang === 'ar' ? w.name_ar : w.name_fr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="supplier-address"
                      className="block text-sm font-medium text-charcoal"
                    >
                      {t('auth.address')}
                    </label>
                    <input
                      id="supplier-address"
                      type="text"
                      autoComplete="street-address"
                      {...register('address')}
                      className="mt-1.5 block w-full rounded-btn border border-olive/20 bg-white px-3.5 py-2 text-sm"
                    />
                    {errors.address && (
                      <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="supplier-description-fr"
                      className="block text-sm font-medium text-charcoal"
                    >
                      {t('auth.descriptionFr')}
                    </label>
                    <textarea
                      id="supplier-description-fr"
                      rows={2}
                      autoComplete="off"
                      {...register('description_fr')}
                      className="mt-1.5 block w-full rounded-btn border border-olive/20 bg-white px-3.5 py-2 text-sm"
                    />
                    {errors.description_fr && (
                      <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="supplier-description-ar"
                      className="block text-sm font-medium text-charcoal"
                    >
                      {t('auth.descriptionAr')}
                    </label>
                    <textarea
                      id="supplier-description-ar"
                      rows={2}
                      dir="rtl"
                      autoComplete="off"
                      {...register('description_ar')}
                      className="mt-1.5 block w-full rounded-btn border border-olive/20 bg-white px-3.5 py-2 text-sm"
                    />
                    {errors.description_ar && (
                      <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="supplier-logo-url"
                    className="block text-sm font-medium text-charcoal"
                  >
                    {t('auth.logoUrl')}
                  </label>
                  <input
                    id="supplier-logo-url"
                    type="url"
                    autoComplete="url"
                    spellCheck={false}
                    dir="ltr"
                    {...register('logo_url')}
                    placeholder="https://res.cloudinary.com/…"
                    className="mt-1.5 block w-full rounded-btn border border-olive/20 bg-white px-3.5 py-2 text-sm"
                  />
                  <CloudinaryImageUpload
                    label={t('auth.uploadLogo')}
                    onUpload={(url) =>
                      setValue('logo_url', url, { shouldDirty: true, shouldValidate: true })
                    }
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="zadna-btn-motion flex min-h-[48px] w-full items-center justify-center gap-2 rounded-btn bg-olive px-4 py-3 text-sm font-semibold text-cream shadow-rest hover:bg-olive/90 disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
              ) : (
                <UserPlus className="h-4 w-4" strokeWidth={1.75} />
              )}
              <span>{t('auth.submitRegister')}</span>
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-charcoal/75">
            {t('auth.hasAccount')}{' '}
            <Link to="/login" className="font-semibold text-olive underline underline-offset-4">
              {t('auth.loginTitle')}
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
