import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Globe, Loader2, LogIn, RotateCcw } from 'lucide-react';
import { login } from '@/api/auth';
import { isApiClientError, translateApiError } from '@/api/errors';
import { getHomePathForRole, MOBILE_APP_DEMO_EMAIL, useAuthStore } from '@/features/auth/authStore';
import { Ltr } from '@/components/ui/Ltr';
import { env } from '@/lib/env';
import { resetDemoData } from '@/mocks/db';
import type { SupportedLang } from '@/lib/format';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((s) => s.setSession);
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';
  const demoCustomers = [
    { label: t('auth.demoCustomerMobile'), email: MOBILE_APP_DEMO_EMAIL },
    { label: t('auth.demoCustomerApp'), email: 'customer@demo.dz' },
  ];
  const demoRoleAccounts = [
    { label: t('auth.demoSupplierVerified'), email: 'supplier1@demo.dz' },
    { label: t('auth.demoSupplierUnverified'), email: 'supplier3@demo.dz' },
    { label: t('auth.demoWarehouseAlger'), email: 'local.alger@demo.dz' },
    { label: t('auth.demoRdcNorth'), email: 'regional.north@demo.dz' },
    { label: t('auth.demoDeliveryAgent'), email: 'agent@demo.dz' },
    { label: t('auth.demoAdmin'), email: 'admin@demo.dz' },
  ];

  const [serverError, setServerError] = useState<{
    message: string;
    requestId: string | null;
  } | null>(null);
  const [resetNotice, setResetNotice] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const toggleLanguage = () => {
    void i18n.changeLanguage(lang === 'fr' ? 'ar' : 'fr');
  };

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const res = await login(values);
      setSession(res.access_token, res.user);
      const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
      const target =
        fromPath && fromPath !== '/login' ? fromPath : getHomePathForRole(res.user.role);
      navigate(target, { replace: true });
    } catch (err) {
      setServerError({
        message: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    }
  };

  const handleQuickFill = (email: string) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', 'zadna2026', { shouldValidate: true });
    setServerError(null);
  };

  const handleResetDemo = () => {
    resetDemoData();
    setResetNotice(true);
    window.setTimeout(() => setResetNotice(false), 3000);
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-center bg-cream px-4 py-10">
      <img
        src="/heritage/zellij.svg"
        alt=""
        aria-hidden="true"
        className="heritage-layer heritage-mirror fixed end-0 top-0 h-72 w-72"
      />

      <div className="relative z-10 mx-auto w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src="/icons/zadna-mark.svg"
              alt="ZADNA"
              className="h-9 w-9 rounded-btn border border-olive/10"
            />
            <span className="font-sora text-base font-bold text-olive">
              <Ltr>ZADNA</Ltr> <span className="font-arabic">| زادنا</span>
            </span>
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
          <h1 className="text-2xl font-bold text-charcoal">{t('auth.loginTitle')}</h1>
          <p className="mt-1 text-sm text-charcoal/70">{t('auth.loginSubtitle')}</p>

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
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-charcoal">
                {t('auth.email')}
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                dir="ltr"
                {...register('email')}
                className="mt-1.5 block w-full rounded-btn border border-olive/20 bg-white px-3.5 py-2.5 text-sm text-charcoal focus:border-olive"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
              )}
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-charcoal">
                {t('auth.password')}
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                dir="ltr"
                {...register('password')}
                className="mt-1.5 block w-full rounded-btn border border-olive/20 bg-white px-3.5 py-2.5 text-sm text-charcoal focus:border-olive"
              />
              {errors.password && (
                <p className="mt-1 text-xs text-terracotta">{t('errors.VALIDATION_ERROR')}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="zadna-btn-motion flex min-h-[48px] w-full items-center justify-center gap-2 rounded-btn bg-olive px-4 py-3 text-sm font-semibold text-cream shadow-rest hover:bg-olive/90 disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
              ) : (
                <LogIn className="h-4 w-4" strokeWidth={1.75} />
              )}
              <span>{t('auth.submitLogin')}</span>
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-charcoal/75">
            {t('auth.noAccount')}{' '}
            <Link to="/register" className="font-semibold text-olive underline underline-offset-4">
              {t('auth.registerTitle')}
            </Link>
          </p>
        </div>

        {env.useMocks && (
          <div className="surface-card-compact p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-earth">
                {t('auth.demoAccounts')}
              </h2>
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1 text-xs font-medium text-olive hover:underline"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{t('auth.resetDemo')}</span>
              </button>
            </div>
            {resetNotice && (
              <p className="mt-2 text-xs font-medium text-green">{t('auth.demoResetDone')}</p>
            )}
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {demoCustomers.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => handleQuickFill(acc.email)}
                  className="flex min-h-14 flex-col items-start justify-center rounded-btn border border-olive/20 bg-cream/70 px-3 py-2 text-start transition hover:border-olive/40 hover:bg-cream"
                >
                  <span className="text-xs font-semibold text-charcoal">{acc.label}</span>
                  <Ltr className="mt-0.5 text-[11px] text-charcoal/65">{acc.email}</Ltr>
                </button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {demoRoleAccounts.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => handleQuickFill(acc.email)}
                  className="rounded-btn border border-olive/15 bg-white px-2.5 py-1 text-xs font-medium text-charcoal transition hover:border-olive/40 hover:bg-cream"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
