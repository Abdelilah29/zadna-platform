import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, BadgeCheck, MapPin } from 'lucide-react';
import { getAdminUsers, verifySupplier } from '@/api/admin';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import { cn } from '@/lib/cn';

export function AdminSuppliersPage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const isAr = i18n.language.toLowerCase().startsWith('ar');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const suppliersQuery = useQuery({
    queryKey: queryKeys.adminUsers({ role: 'SUPPLIER', page, page_size: pageSize }),
    queryFn: () => getAdminUsers({ role: 'SUPPLIER', page, page_size: pageSize }),
  });

  const verifyMutation = useMutation({
    mutationFn: (input: { id: string; is_verified: boolean }) =>
      verifySupplier(input.id, input.is_verified),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      pushToast({ tone: 'success', title: t('admin.supplierVerifyUpdated') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const suppliers = suppliersQuery.data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((suppliersQuery.data?.total ?? 0) / pageSize));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">{t('admin.suppliersTitle')}</h1>
        <p className="mt-1 text-sm text-charcoal/70">{t('admin.suppliersSubtitle')}</p>
      </div>

      {suppliersQuery.isError && (
        <ErrorBanner
          message={translateApiError(suppliersQuery.error)}
          onRetry={() => void suppliersQuery.refetch()}
        />
      )}

      {suppliersQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="surface-card h-36 p-5 zadna-skeleton" />
          ))}
        </div>
      ) : suppliers.length === 0 ? (
        <EmptyState
          icon={<BadgeCheck className="h-6 w-6" strokeWidth={1.75} />}
          title={t('admin.noSuppliers')}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {suppliers.map((sup) => {
            const profile = sup.supplier_profile;
            const isVerified = Boolean(profile?.is_verified);
            const farmName = isAr
              ? profile?.farm_name_ar || profile?.farm_name_fr || sup.full_name
              : profile?.farm_name_fr || profile?.farm_name_ar || sup.full_name;
            const desc = isAr ? profile?.description_ar : profile?.description_fr;

            return (
              <article
                key={sup.id}
                className="surface-card flex flex-col justify-between gap-4 p-5"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-charcoal">{farmName}</h2>
                      <p className="text-xs text-charcoal/70">
                        {sup.full_name} · <Ltr>{sup.email}</Ltr>
                      </p>
                      <p className="text-xs text-charcoal/65">
                        <Ltr>{sup.phone}</Ltr>
                      </p>
                    </div>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold text-charcoal',
                        isVerified ? 'border-green/30 bg-green/15' : 'border-amber/35 bg-amber/15',
                      )}
                    >
                      {isVerified ? (
                        <BadgeCheck className="h-3.5 w-3.5 text-green" strokeWidth={2} />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-amber" strokeWidth={2} />
                      )}
                      {isVerified ? t('admin.verified') : t('admin.unverified')}
                    </span>
                  </div>

                  {profile && (
                    <>
                      <p className="inline-flex items-center gap-1 text-xs text-charcoal/70">
                        <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                        <span>
                          {t('admin.wilaya')} {profile.wilaya_code} · {profile.address}
                        </span>
                      </p>
                      {desc && <p className="text-xs text-charcoal/80">{desc}</p>}
                    </>
                  )}
                </div>

                <div className="flex justify-end border-t border-olive/10 pt-3">
                  <Button
                    variant={isVerified ? 'secondary' : 'primary'}
                    size="sm"
                    loading={verifyMutation.isPending && verifyMutation.variables?.id === sup.id}
                    onClick={() => verifyMutation.mutate({ id: sup.id, is_verified: !isVerified })}
                  >
                    {isVerified ? t('admin.unverify') : t('admin.verify')}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!suppliersQuery.isLoading && (suppliersQuery.data?.total ?? 0) > pageSize && (
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            {t('admin.previousPage')}
          </Button>
          <span className="text-xs text-charcoal/70">
            {t('admin.pageOf', { page, totalPages })}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
          >
            {t('admin.nextPage')}
          </Button>
        </div>
      )}
    </div>
  );
}
