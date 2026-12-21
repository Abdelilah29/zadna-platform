import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';

interface AuthStubProps {
  mode: 'login' | 'register';
}

export function StubPage({ mode }: AuthStubProps) {
  const { t } = useTranslation();

  return (
    <div data-area="auth" className="min-h-screen bg-cream p-6 md:p-10">
      <div className="mx-auto max-w-md surface-card p-8">
        <p className="text-xs font-medium uppercase tracking-wider text-earth">
          {t('common.phaseLabel')}
        </p>
        <h1 className="mt-2 text-2xl font-bold text-charcoal">
          {mode === 'login' ? t('auth.loginTitle') : t('auth.registerTitle')}
        </h1>
        <Link
          to="/"
          className="zadna-btn-motion mt-6 inline-flex items-center gap-2 rounded-btn bg-olive px-4 py-2.5 text-sm font-medium text-cream shadow-rest hover:bg-olive/90"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
          <span>{t('common.back')}</span>
        </Link>
      </div>
    </div>
  );
}
