import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getNotifications, markNotificationRead } from '@/api/notifications';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { formatAlgiersDate, type SupportedLang } from '@/lib/format';
import { useAuthStore } from '@/features/auth/authStore';
import { cn } from '@/lib/cn';
import { useToastStore } from '@/components/ui/toastStore';

export function NotificationCenter({
  tone = 'light',
  className,
}: {
  tone?: 'light' | 'dark';
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const pushToast = useToastStore((state) => state.push);
  const [open, setOpen] = useState(false);
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const notificationsQuery = useQuery({
    queryKey: queryKeys.notifications(),
    queryFn: () => getNotifications({ page: 1, page_size: 10 }),
    enabled: Boolean(user),
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
  });

  const markReadMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (error) => {
      pushToast({
        tone: 'error',
        title: translateApiError(error),
        requestId: isApiClientError(error) ? error.requestId : null,
      });
    },
  });

  if (!user) return null;

  const data = notificationsQuery.data;
  const buttonTone =
    tone === 'dark'
      ? 'border-cream/25 bg-cream/15 text-cream hover:bg-cream/25'
      : 'border-olive/15 bg-white text-olive hover:bg-cream';

  return (
    <div className={cn('relative shrink-0', className)}>
      <button
        type="button"
        aria-label={`${t('common.notifications')} (${data?.unread_count ?? 0})`}
        aria-controls="zadna-notifications-panel"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'relative flex h-11 w-11 items-center justify-center rounded-btn border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive focus-visible:ring-offset-2',
          buttonTone,
        )}
      >
        <Bell className="h-5 w-5" strokeWidth={1.75} />
        {(data?.unread_count ?? 0) > 0 && (
          <span className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-terracotta px-1 text-[10px] font-bold text-white">
            {data && data.unread_count > 99 ? '99+' : data?.unread_count}
          </span>
        )}
      </button>

      <section
        id="zadna-notifications-panel"
        aria-label={t('common.notifications')}
        hidden={!open}
        className="absolute end-0 top-full z-50 mt-2 max-h-[min(70vh,28rem)] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-card border border-olive/15 bg-white text-charcoal shadow-overlay"
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-olive/10 bg-white px-4 py-3">
          <h2 className="text-sm font-bold">{t('common.notifications')}</h2>
          {data && (
            <span className="text-xs font-semibold text-charcoal/70">{data.unread_count}</span>
          )}
        </div>

        {notificationsQuery.isLoading ? (
          <p className="px-4 py-5 text-sm text-charcoal/70">{t('common.notificationLoading')}</p>
        ) : notificationsQuery.isError ? (
          <div className="space-y-2 px-4 py-4">
            <p role="alert" className="text-sm text-terracotta">
              {translateApiError(notificationsQuery.error)}
            </p>
            <button
              type="button"
              onClick={() => void notificationsQuery.refetch()}
              className="text-sm font-semibold text-olive underline underline-offset-2"
            >
              {t('common.retry')}
            </button>
          </div>
        ) : data?.items.length ? (
          <ul className="divide-y divide-olive/10">
            {data.items.map((notification) => (
              <li
                key={notification.id}
                className={cn(
                  'flex items-start gap-3 px-4 py-3',
                  !notification.is_read && 'bg-cream/55',
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{notification.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-charcoal/75">
                    {notification.body}
                  </p>
                  <p className="mt-1.5 text-[11px] text-charcoal/60">
                    {formatAlgiersDate(notification.created_at, lang)}
                  </p>
                </div>
                {!notification.is_read && (
                  <button
                    type="button"
                    aria-label={t('common.notificationMarkRead')}
                    disabled={markReadMutation.isPending}
                    onClick={() => markReadMutation.mutate(notification.id)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-btn border border-olive/15 text-olive hover:bg-cream disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" strokeWidth={2} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-5 text-sm text-charcoal/70">{t('common.notificationEmpty')}</p>
        )}
      </section>
    </div>
  );
}
