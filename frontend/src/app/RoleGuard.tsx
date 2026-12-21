import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import type { UserRole } from '@/api/types';
import { getHomePathForRole, useAuthStore } from '@/features/auth/authStore';

interface RoleGuardProps {
  allowedRoles: readonly UserRole[];
  children: ReactNode;
}

export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);

  if (!token || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    const homePath = getHomePathForRole(user.role);
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream p-6">
        <div className="surface-card max-w-md p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-terracotta/15 text-terracotta">
            <ShieldAlert className="h-6 w-6" strokeWidth={1.75} />
          </div>
          <h1 className="mt-4 text-xl font-bold text-charcoal">{t('auth.forbiddenTitle')}</h1>
          <p className="mt-2 text-sm text-charcoal/80">
            {t('auth.forbiddenBody', { role: user.role })}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={homePath}
              className="zadna-btn-motion inline-flex min-h-[40px] items-center gap-2 rounded-btn bg-olive px-4 py-2 text-sm font-medium text-cream shadow-rest hover:bg-olive/90"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
              <span>{t('auth.goToMySpace')}</span>
            </Link>
            <button
              type="button"
              onClick={clearSession}
              className="zadna-btn-motion inline-flex min-h-[40px] items-center rounded-btn border border-olive/20 bg-white px-4 py-2 text-sm font-medium text-charcoal hover:border-olive/40"
            >
              {t('auth.logout')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
