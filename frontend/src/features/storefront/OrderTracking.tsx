import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, X } from 'lucide-react';
import type { Order, SubOrder, SubOrderStatus } from '@/api/types';
import { transitionSubOrder } from '@/api/orders';
import { ApiClientError, translateApiError } from '@/api/errors';
import { Button } from '@/components/ui/Button';
import { Ltr } from '@/components/ui/Ltr';
import { Modal } from '@/components/ui/Modal';
import { StatusPill } from '@/components/ui/StatusPill';
import { formatDzd, type SupportedLang } from '@/lib/format';

const ORDER_STEPS: SubOrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export function SubOrderTracker({ subOrder }: { subOrder: SubOrder }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const cancelMutation = useMutation({
    mutationFn: () =>
      transitionSubOrder(subOrder.id, {
        to_status: 'CANCELLED',
      }),
    onSuccess: async () => {
      setConfirmOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
  });

  const currentIndex = ORDER_STEPS.indexOf(subOrder.status);
  const terminal = subOrder.status === 'CANCELLED' || subOrder.status === 'REJECTED';

  return (
    <section className="rounded-card-compact border border-olive/10 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-charcoal/60">{t('storefront.subOrder')}</p>
          <p className="mt-0.5 font-sora text-sm font-semibold text-charcoal">
            {subOrder.supplier.farm_name_fr}
          </p>
        </div>
        <StatusPill status={subOrder.status} />
      </div>

      <ol className="mt-4 grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-6">
        {ORDER_STEPS.map((status, index) => {
          const complete = !terminal && currentIndex >= index;
          const current = !terminal && currentIndex === index;
          return (
            <li key={status} className="min-w-0 text-center">
              <span
                className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full border ${
                  complete
                    ? 'border-green bg-green text-white'
                    : 'border-olive/20 bg-cream text-charcoal/45'
                }`}
                aria-current={current ? 'step' : undefined}
              >
                {complete && index < currentIndex ? (
                  <Check className="h-4 w-4" strokeWidth={2} />
                ) : (
                  <span className="text-[10px] font-semibold">{index + 1}</span>
                )}
              </span>
              <span className="mt-1 block truncate text-[10px] leading-tight text-charcoal/70">
                {t(`common.status.${status}`)}
              </span>
            </li>
          );
        })}
      </ol>

      {terminal && (
        <div className="mt-3 flex items-center gap-2 text-sm text-charcoal/75">
          <X className="h-4 w-4 text-terracotta" />
          <span>{t(`common.status.${subOrder.status}`)}</span>
          {subOrder.rejection_reason && <span>— {subOrder.rejection_reason}</span>}
        </div>
      )}

      {subOrder.allowed_transitions.includes('CANCELLED') && (
        <div className="mt-3 flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => setConfirmOpen(true)}>
            {t('storefront.cancelSubOrder')}
          </Button>
        </div>
      )}

      {cancelMutation.error && (
        <p role="alert" className="mt-2 text-xs text-terracotta">
          {translateApiError(cancelMutation.error)}
          {cancelMutation.error instanceof ApiClientError && cancelMutation.error.requestId
            ? ` (${t('errors.requestIdLabel')}: ${cancelMutation.error.requestId})`
            : ''}
        </p>
      )}

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t('storefront.cancelSubOrderTitle')}
        subtitle={subOrder.sub_order_number}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              {t('common.back')}
            </Button>
            <Button
              variant="destructive"
              loading={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              {t('storefront.confirmCancel')}
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-charcoal/80">
          {t('storefront.cancelSubOrderBody')}
        </p>
      </Modal>
    </section>
  );
}

export function OrderAmount({ order, lang }: { order: Order; lang: SupportedLang }) {
  const { t } = useTranslation();
  return (
    <div>
      <p className="text-xs text-charcoal/60">{t('storefront.total')}</p>
      <p className="font-sora font-bold text-olive">
        <Ltr>{formatDzd(order.total_dzd, lang)}</Ltr>
      </p>
    </div>
  );
}
