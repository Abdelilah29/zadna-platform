import { useState } from 'react';
import Decimal from 'decimal.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ChevronLeft, ChevronRight, PackageCheck, XCircle } from 'lucide-react';
import {
  approveRdcSupply,
  getRdcSupplies,
  receiveRdcSupply,
  rejectRdcSupply,
} from '@/api/logistics';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StatusPill } from '@/components/ui/StatusPill';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import { cn } from '@/lib/cn';
import type { SupplyRequest, SupplyStatus } from '@/api/types';

const STATUS_TABS: Array<'' | SupplyStatus> = [
  '',
  'REQUESTED',
  'APPROVED',
  'IN_TRANSIT',
  'RECEIVED',
  'REJECTED',
  'CANCELLED',
];
const PAGE_SIZE = 20;

export function RdcSuppliesPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);

  const [statusFilter, setStatusFilter] = useState<'' | SupplyStatus>('');
  const [page, setPage] = useState(1);
  const [qaTarget, setQaTarget] = useState<SupplyRequest | null>(null);
  const [qtyReceived, setQtyReceived] = useState('');
  const [qualityApproved, setQualityApproved] = useState(true);
  const [qaNote, setQaNote] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');

  const [rejectTarget, setRejectTarget] = useState<SupplyRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [qaError, setQaError] = useState<string | null>(null);
  const [rejectError, setRejectError] = useState<string | null>(null);

  const suppliesQuery = useQuery({
    queryKey: queryKeys.rdcSupplies({
      status: statusFilter || undefined,
      page,
      page_size: PAGE_SIZE,
    }),
    queryFn: () =>
      getRdcSupplies({ status: statusFilter || undefined, page, page_size: PAGE_SIZE }),
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['rdc', 'supplies'] }),
      queryClient.invalidateQueries({ queryKey: ['warehouse', 'inventory'] }),
    ]);
  };

  const approveMutation = useMutation({
    mutationFn: approveRdcSupply,
    onSuccess: async () => {
      await invalidate();
      pushToast({ tone: 'success', title: t('rdc.supplyUpdated') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (input: { id: string; reason: string }) => rejectRdcSupply(input.id, input.reason),
    onSuccess: async () => {
      await invalidate();
      pushToast({ tone: 'info', title: t('rdc.supplyUpdated') });
      setRejectTarget(null);
      setRejectReason('');
      setRejectError(null);
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const receiveMutation = useMutation({
    mutationFn: (input: { id: string }) =>
      receiveRdcSupply(input.id, {
        qty_received: qtyReceived.trim(),
        quality_approved: qualityApproved,
        qa_note: qaNote.trim() || null,
        quality_photo_url: photoUrl.trim() || null,
      }),
    onSuccess: async () => {
      await invalidate();
      pushToast({ tone: 'success', title: t('rdc.supplyUpdated') });
      setQaTarget(null);
      setQaError(null);
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const variancePct = (() => {
    if (!qaTarget || !qtyReceived.trim()) return null;
    try {
      const req = new Decimal(qaTarget.qty_requested);
      const rec = new Decimal(qtyReceived);
      if (req.isZero()) return null;
      return rec.minus(req).div(req).mul(100);
    } catch {
      return null;
    }
  })();

  const supplies = suppliesQuery.data?.items ?? [];
  const pageCount = Math.ceil((suppliesQuery.data?.total ?? 0) / PAGE_SIZE);

  const submitReceive = () => {
    if (!qaTarget) return;
    let quantity: Decimal;
    try {
      quantity = new Decimal(qtyReceived.trim());
    } catch {
      setQaError(t('supplier.supplyQtyInvalid'));
      return;
    }
    if (
      !quantity.isFinite() ||
      quantity.lt(0) ||
      (qaTarget.product.unit_type === 'UNIT' && !quantity.isInteger()) ||
      (qaTarget.product.unit_type === 'WEIGHT_KG' && quantity.decimalPlaces() > 3)
    ) {
      setQaError(t('supplier.supplyQtyInvalid'));
      return;
    }
    if (!qualityApproved && !qaNote.trim()) {
      setQaError(t('rdc.rejectReasonRequired'));
      return;
    }
    if (photoUrl.trim()) {
      try {
        const parsedUrl = new URL(photoUrl);
        if (!['http:', 'https:'].includes(parsedUrl.protocol))
          throw new Error('Unsupported protocol');
      } catch {
        setQaError(t('rdc.photoUrlInvalid'));
        return;
      }
    }
    setQaError(null);
    receiveMutation.mutate({ id: qaTarget.id });
  };

  const submitReject = () => {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setRejectError(t('rdc.rejectReasonRequired'));
      return;
    }
    setRejectError(null);
    rejectMutation.mutate({ id: rejectTarget.id, reason: rejectReason.trim() });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-charcoal">{t('rdc.suppliesTitle')}</h1>
        <p className="mt-1 text-sm text-charcoal/70">{t('rdc.suppliesSubtitle')}</p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab || 'all'}
            type="button"
            onClick={() => {
              setStatusFilter(tab);
              setPage(1);
            }}
            className={cn(
              'min-h-[36px] rounded-full border px-3.5 py-1 text-xs font-semibold transition',
              statusFilter === tab
                ? 'border-olive bg-olive text-cream shadow-rest'
                : 'border-olive/15 bg-white text-charcoal/80 hover:border-olive/40',
            )}
          >
            {tab ? t(`common.status.${tab}`) : t('rdc.all')}
          </button>
        ))}
      </div>

      {suppliesQuery.isError && (
        <ErrorBanner
          message={translateApiError(suppliesQuery.error)}
          onRetry={() => void suppliesQuery.refetch()}
        />
      )}

      {suppliesQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="surface-card h-28 zadna-skeleton" />
          ))}
        </div>
      ) : supplies.length === 0 ? (
        <EmptyState
          icon={<PackageCheck className="h-6 w-6" strokeWidth={1.75} />}
          title={t('rdc.emptySupplies')}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {supplies.map((sr) => (
            <article key={sr.id} className="surface-card flex flex-col justify-between gap-4 p-5">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-sora text-sm font-bold text-charcoal">
                      <Ltr>{sr.request_number}</Ltr>
                    </p>
                    <p className="text-xs text-charcoal/70">{sr.supplier.farm_name_fr}</p>
                  </div>
                  <StatusPill status={sr.status} />
                </div>
                <p className="text-sm font-semibold text-charcoal">
                  {sr.product.name_fr} — <Ltr>{sr.qty_requested}</Ltr>
                </p>
                {sr.delivery_info && (
                  <p className="text-xs text-charcoal/70">
                    <Ltr>
                      {sr.delivery_info.date} · {sr.delivery_info.vehicle}
                    </Ltr>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-olive/10 pt-3">
                {sr.status === 'REQUESTED' && (
                  <>
                    <Button
                      variant="destructive"
                      size="sm"
                      icon={<XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />}
                      onClick={() => {
                        setRejectTarget(sr);
                        setRejectReason('');
                      }}
                    >
                      {t('rdc.reject')}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />}
                      loading={approveMutation.isPending && approveMutation.variables === sr.id}
                      onClick={() => approveMutation.mutate(sr.id)}
                    >
                      {t('rdc.approve')}
                    </Button>
                  </>
                )}
                {sr.status === 'IN_TRANSIT' && (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<PackageCheck className="h-3.5 w-3.5" strokeWidth={1.75} />}
                    onClick={() => {
                      setQaTarget(sr);
                      setQtyReceived(sr.qty_requested);
                      setQualityApproved(true);
                      setQaNote('');
                      setPhotoUrl('');
                      setQaError(null);
                    }}
                  >
                    {t('rdc.receiveQa')}
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {pageCount > 1 && (
        <div className="flex items-center justify-between rounded-card-compact border border-olive/10 bg-white px-4 py-2.5 text-xs text-charcoal/80">
          <span>
            <Ltr>
              {page} / {pageCount} ({suppliesQuery.data?.total ?? 0})
            </Ltr>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
              aria-label="Previous page"
              className="flex h-8 w-8 items-center justify-center rounded-btn border border-olive/15 text-olive hover:border-olive/40 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              disabled={page >= pageCount}
              onClick={() => setPage((current) => current + 1)}
              aria-label="Next page"
              className="flex h-8 w-8 items-center justify-center rounded-btn border border-olive/15 text-olive hover:border-olive/40 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4 rtl:rotate-180" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}

      {/* QA Reception Modal */}
      <Modal
        open={Boolean(qaTarget)}
        onClose={() => setQaTarget(null)}
        title={t('rdc.qaTitle')}
        subtitle={qaTarget ? `${qaTarget.request_number} · ${qaTarget.product.name_fr}` : undefined}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setQaTarget(null)}>
              {t('rdc.cancel')}
            </Button>
            <Button variant="primary" loading={receiveMutation.isPending} onClick={submitReceive}>
              {t('rdc.confirmReceive')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {qaError && <ErrorBanner message={qaError} />}
          <div className="rounded-btn border border-olive/15 bg-cream/60 p-3 text-xs text-charcoal/80">
            {t('rdc.qaNote')}
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('rdc.qtyReceived')}</label>
            <input
              type="text"
              dir="ltr"
              value={qtyReceived}
              onChange={(e) => setQtyReceived(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
            {variancePct !== null && (
              <p
                className={cn(
                  'mt-1 text-xs font-semibold',
                  variancePct.abs().gt(2) ? 'text-terracotta' : 'text-green',
                )}
              >
                {t('rdc.variance')}:{' '}
                <Ltr>
                  {variancePct.gt(0) ? '+' : ''}
                  {variancePct.toFixed(1)}%
                </Ltr>
              </p>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={qualityApproved}
              onChange={(e) => setQualityApproved(e.target.checked)}
              className="h-4 w-4 rounded border-olive/30 text-olive"
            />
            <span>{t('rdc.qualityApproved')}</span>
          </label>
          <div>
            <label className="block text-xs font-semibold">{t('rdc.qaComment')}</label>
            <textarea
              rows={2}
              value={qaNote}
              onChange={(e) => setQaNote(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">{t('rdc.photoUrl')}</label>
            <input
              type="url"
              dir="ltr"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              className="mt-1 block w-full rounded-btn border border-olive/20 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </Modal>

      {/* Reject Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        dangerHeader
        size="sm"
        title={t('rdc.rejectTitle')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              {t('rdc.cancel')}
            </Button>
            <Button
              variant="destructive"
              loading={rejectMutation.isPending}
              onClick={() => submitReject()}
            >
              {t('rdc.confirmReject')}
            </Button>
          </div>
        }
      >
        {rejectError && <ErrorBanner message={rejectError} />}
        <label className="block text-xs font-semibold">{t('rdc.rejectReason')}</label>
        <textarea
          rows={3}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          className="mt-1.5 block w-full rounded-btn border border-terracotta/30 px-3 py-2 text-sm"
        />
      </Modal>
    </div>
  );
}
