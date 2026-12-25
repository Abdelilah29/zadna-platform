import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Globe, LogOut, Phone, User } from 'lucide-react';
import { useAuthStore } from '@/features/auth/authStore';
import { Button } from '@/components/ui/Button';
import { Ltr } from '@/components/ui/Ltr';
import type { SupportedLang } from '@/lib/format';

export function DeliveryProfilePage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-charcoal">{t('delivery.profileTitle')}</h1>

      <section className="surface-card space-y-4 p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-olive/10 text-olive">
            <User className="h-6 w-6" strokeWidth={1.75} />
          </span>
          <div>
            <p className="text-base font-bold text-charcoal">{user?.full_name ?? '—'}</p>
            <p className="inline-flex items-center gap-1 text-xs text-charcoal/70">
              <Phone className="h-3.5 w-3.5" strokeWidth={1.75} />
              <Ltr>{user?.phone ?? '—'}</Ltr>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void i18n.changeLanguage(lang === 'fr' ? 'ar' : 'fr')}
          className="flex min-h-[48px] w-full items-center justify-between rounded-btn border border-olive/15 bg-cream/40 px-4 text-sm font-semibold text-charcoal"
        >
          <span className="inline-flex items-center gap-2">
            <Globe className="h-4 w-4 text-olive" strokeWidth={1.75} />
            {t('delivery.language')}
          </span>
          <span className="text-olive">
            {lang === 'fr' ? t('common.switchToAr') : t('common.switchToFr')}
          </span>
        </button>

        <Button
          variant="destructive"
          className="min-h-[56px] w-full text-base"
          icon={<LogOut className="h-5 w-5 rtl:rotate-180" strokeWidth={1.75} />}
          onClick={() => {
            clearSession();
            navigate('/login', { replace: true });
          }}
        >
          {t('auth.logout')}
        </Button>
      </section>
    </div>
  );
}
