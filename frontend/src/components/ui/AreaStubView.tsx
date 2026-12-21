import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, LogOut } from 'lucide-react';
import { useAuthStore } from '@/features/auth/authStore';

interface StubPageProps {
  areaKey: 'storefront' | 'supplier' | 'warehouse' | 'rdc' | 'delivery' | 'admin';
}

export function AreaStubView({ areaKey }: StubPageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);

  const handleLogout = () => {
    clearSession();
    navigate('/login', { replace: true });
  };

  return (
    <div data-area={areaKey} className="min-h-screen bg-cream p-6 md:p-10">
      <div className="mx-auto max-w-2xl surface-card p-8">
        <p className="text-xs font-medium uppercase tracking-wider text-earth">
          {t('common.phaseLabel')}
        </p>
        <h1 className="mt-2 text-2xl font-bold text-charcoal">{t(`${areaKey}.title`)}</h1>
        <p className="mt-2 text-sm text-charcoal/80">{t(`${areaKey}.subtitle`)}</p>

        {user && (
          <div className="mt-4 rounded-card-compact border border-olive/15 bg-cream/60 px-4 py-3 text-sm">
            <span className="font-semibold text-olive">{user.full_name}</span> ·{' '}
            <span className="text-charcoal/75">{user.role}</span>
            {user.assigned_warehouse && (
              <span className="text-charcoal/75"> · {user.assigned_warehouse.name_fr}</span>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            to="/"
            className="zadna-btn-motion inline-flex items-center gap-2 rounded-btn bg-olive px-4 py-2.5 text-sm font-medium text-cream shadow-rest hover:bg-olive/90"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
            <span>{t('common.back')}</span>
          </Link>

          {user && (
            <button
              type="button"
              onClick={handleLogout}
              className="zadna-btn-motion inline-flex items-center gap-2 rounded-btn border border-olive/20 bg-white px-4 py-2.5 text-sm font-medium text-charcoal hover:border-olive/40"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
              <span>{t('auth.logout')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
