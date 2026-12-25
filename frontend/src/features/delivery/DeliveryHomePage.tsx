import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Phone,
  Play,
  ShieldCheck,
  Truck,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  confirmDelivery,
  failDelivery,
  getAssignedDeliveries,
  getDeliverySummary,
  startDelivery,
  updateDeliveryAvailability,
} from '@/api/delivery';
import { queryKeys } from '@/api/queryKeys';
import { isApiClientError, translateApiError } from '@/api/errors';
import { useAuthStore } from '@/features/auth/authStore';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StatusPill } from '@/components/ui/StatusPill';
import { EmptyState } from '@/components/ui/EmptyState';
import { Ltr } from '@/components/ui/Ltr';
import { useToastStore } from '@/components/ui/toastStore';
import { formatDzd, type SupportedLang } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { AssignedDelivery, DeliverySummary } from '@/api/types';

const CACHE_KEY = 'zadna_delivery_cached_list_v1';
const SUMMARY_CACHE_KEY = 'zadna_delivery_summary_cache_v1';
const QUEUE_KEY = 'zadna_delivery_offline_queue_v1';

type QueuedAction =
  | { id: string; type: 'start'; orderId: string; createdAt: string }
  | { id: string; type: 'fail'; orderId: string; reason: string; createdAt: string };

type QueuedActionInput =
  | { type: 'start'; orderId: string; createdAt: string }
  | { type: 'fail'; orderId: string; reason: string; createdAt: string };

function storageKey(prefix: string, agentId: string) {
  return `${prefix}:${encodeURIComponent(agentId)}`;
}

function readCache(key: string): AssignedDelivery[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as AssignedDelivery[]) : [];
  } catch {
    return [];
  }
}

function readSummaryCache(key: string): DeliverySummary | undefined {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as DeliverySummary) : undefined;
  } catch {
    return undefined;
  }
}

function readQueue(key: string): QueuedAction[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const actions: QueuedAction[] = [];
    for (const entry of parsed) {
      if (
        !entry ||
        typeof entry !== 'object' ||
        !('orderId' in entry) ||
        typeof entry.orderId !== 'string' ||
        !('createdAt' in entry) ||
        typeof entry.createdAt !== 'string'
      ) {
        continue;
      }
      const id = 'id' in entry && typeof entry.id === 'string' ? entry.id : crypto.randomUUID();
      if ('type' in entry && entry.type === 'start') {
        actions.push({ id, type: 'start', orderId: entry.orderId, createdAt: entry.createdAt });
        continue;
      }
      if (
        'type' in entry &&
        entry.type === 'fail' &&
        'reason' in entry &&
        typeof entry.reason === 'string'
      ) {
        actions.push({
          id,
          type: 'fail',
          orderId: entry.orderId,
          reason: entry.reason,
          createdAt: entry.createdAt,
        });
      }
    }
    return actions;
  } catch {
    return [];
  }
}

export function DeliveryHomePage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const user = useAuthStore((s) => s.user);
  const agentId = user?.id ?? 'anonymous';
  const cacheStorageKey = storageKey(CACHE_KEY, agentId);
  const summaryStorageKey = storageKey(SUMMARY_CACHE_KEY, agentId);
  const queueStorageKey = storageKey(QUEUE_KEY, agentId);
  const assignedQueryKey = useMemo(
    () => [...queryKeys.deliveriesAssigned, agentId] as const,
    [agentId],
  );
  const summaryQueryKey = useMemo(
    () => [...queryKeys.deliveriesSummary, agentId] as const,
    [agentId],
  );
  const lang: SupportedLang = i18n.language.toLowerCase().startsWith('ar') ? 'ar' : 'fr';

  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [isAvailable, setIsAvailable] = useState(Boolean(user?.is_available ?? true));
  const [queueAgentId, setQueueAgentId] = useState(agentId);
  const [queue, setQueue] = useState<QueuedAction[]>(() => readQueue(queueStorageKey));
  const activeQueue = useMemo(
    () => (queueAgentId === agentId ? queue : []),
    [queueAgentId, agentId, queue],
  );
  const syncingQueue = useRef(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  // Confirm modal state
  const [confirmTarget, setConfirmTarget] = useState<AssignedDelivery | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [cashCollected, setCashCollected] = useState(false);
  const [photoUrl, setPhotoUrl] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [shake, setShake] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  // Fail modal state
  const [failTarget, setFailTarget] = useState<AssignedDelivery | null>(null);
  const [failReason, setFailReason] = useState('');
  const [failError, setFailError] = useState<string | null>(null);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setTimeout(() => setCooldownSec((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSec]);

  useEffect(() => {
    if (queueAgentId === agentId) return;
    setQueueAgentId(agentId);
    setQueue(readQueue(queueStorageKey));
  }, [agentId, queueAgentId, queueStorageKey]);

  const assignedQuery = useQuery({
    queryKey: assignedQueryKey,
    queryFn: async () => {
      const data = await getAssignedDeliveries();
      try {
        localStorage.setItem(cacheStorageKey, JSON.stringify(data));
      } catch {
        pushToast({ tone: 'error', title: t('delivery.offlineCacheFailed') });
      }
      return data;
    },
    enabled: online,
  });

  const summaryQuery = useQuery({
    queryKey: summaryQueryKey,
    queryFn: async () => {
      const data = await getDeliverySummary();
      try {
        localStorage.setItem(summaryStorageKey, JSON.stringify(data));
      } catch {
        pushToast({ tone: 'error', title: t('delivery.offlineCacheFailed') });
      }
      return data;
    },
    enabled: online,
  });

  // Sync queued start/fail actions when back online
  useEffect(() => {
    if (!online || activeQueue.length === 0 || queueAgentId !== agentId || syncingQueue.current) {
      return;
    }
    let cancelled = false;
    const flush = async () => {
      syncingQueue.current = true;
      let remaining = [...activeQueue];
      let syncError: unknown = null;
      for (const action of activeQueue) {
        if (cancelled) break;
        try {
          if (action.type === 'start') {
            await startDelivery(action.orderId);
          } else {
            await failDelivery(action.orderId, { reason: action.reason });
          }
        } catch (error) {
          syncError = error;
          break;
        }
        remaining = remaining.filter((queued) => queued.id !== action.id);
        try {
          localStorage.setItem(queueStorageKey, JSON.stringify(remaining));
        } catch (error) {
          remaining = [action, ...remaining];
          syncError = error;
          break;
        }
      }
      syncingQueue.current = false;
      if (cancelled) return;
      setQueueAgentId(agentId);
      setQueue(remaining);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: assignedQueryKey }),
        queryClient.invalidateQueries({ queryKey: summaryQueryKey }),
      ]);
      if (syncError) {
        pushToast({
          tone: 'error',
          title: translateApiError(syncError) || t('delivery.syncFailed'),
          requestId: isApiClientError(syncError) ? syncError.requestId : null,
        });
      }
    };
    void flush();
    return () => {
      cancelled = true;
    };
  }, [
    activeQueue,
    agentId,
    assignedQueryKey,
    online,
    pushToast,
    queueAgentId,
    queueStorageKey,
    queryClient,
    summaryQueryKey,
    t,
  ]);

  const deliveries = useMemo<AssignedDelivery[]>(() => {
    if (online && assignedQuery.data) return assignedQuery.data;
    return readCache(cacheStorageKey);
  }, [online, assignedQuery.data, cacheStorageKey]);

  const selectedOrder = useMemo(
    () => deliveries.find((d) => d.order_id === selectedOrderId) ?? null,
    [deliveries, selectedOrderId],
  );

  const enqueue = (action: QueuedActionInput) => {
    if (activeQueue.some((queued) => queued.orderId === action.orderId)) return;
    const next: QueuedAction[] = [...activeQueue, { ...action, id: crypto.randomUUID() }];
    try {
      localStorage.setItem(queueStorageKey, JSON.stringify(next));
    } catch {
      pushToast({ tone: 'error', title: t('delivery.offlineActionSaveFailed') });
      return;
    }
    setQueueAgentId(agentId);
    setQueue(next);
    pushToast({ tone: 'info', title: t('delivery.syncQueued') });
  };

  const pendingOrderIds = useMemo(() => new Set(activeQueue.map((q) => q.orderId)), [activeQueue]);

  const availabilityMutation = useMutation({
    mutationFn: updateDeliveryAvailability,
    onSuccess: (res) => {
      setIsAvailable(res.is_available);
      pushToast({ tone: 'success', title: t('delivery.availabilityUpdated') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const startMutation = useMutation({
    mutationFn: startDelivery,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: assignedQueryKey }),
        queryClient.invalidateQueries({ queryKey: summaryQueryKey }),
      ]);
      pushToast({ tone: 'success', title: t('delivery.deliveryStarted') });
    },
    onError: (err) => {
      pushToast({
        tone: 'error',
        title: translateApiError(err),
        requestId: isApiClientError(err) ? err.requestId : null,
      });
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (input: { orderId: string; code: string; pod_photo_url: string | null }) =>
      confirmDelivery(input.orderId, {
        delivery_code: input.code,
        pod_photo_url: input.pod_photo_url,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: assignedQueryKey }),
        queryClient.invalidateQueries({ queryKey: summaryQueryKey }),
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
      ]);
      pushToast({ tone: 'success', title: t('delivery.deliveryConfirmed') });
      setConfirmTarget(null);
      setSelectedOrderId(null);
      setCodeInput('');
      setCashCollected(false);
      setPhotoUrl('');
      setAttempts(0);
      setConfirmError(null);
    },
    onError: (err) => {
      if (isApiClientError(err) && err.code === 'INVALID_DELIVERY_CODE') {
        const nextAttempts = attempts + 1;
        setAttempts(nextAttempts);
        setShake(true);
        window.setTimeout(() => setShake(false), 400);
        if (nextAttempts >= 3) {
          setCooldownSec(60);
          setAttempts(0);
          setConfirmError(t('delivery.cooldownActive', { seconds: 60 }));
        } else {
          setConfirmError(t('delivery.wrongCode', { remaining: 3 - nextAttempts }));
        }
      } else {
        setConfirmError(translateApiError(err));
      }
    },
  });

  const failMutation = useMutation({
    mutationFn: (input: { orderId: string; reason: string }) =>
      failDelivery(input.orderId, { reason: input.reason }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: assignedQueryKey }),
        queryClient.invalidateQueries({ queryKey: summaryQueryKey }),
      ]);
      pushToast({ tone: 'info', title: t('delivery.deliveryFailed') });
      setFailTarget(null);
      setSelectedOrderId(null);
      setFailReason('');
      setFailError(null);
    },
    onError: (err) => {
      setFailError(translateApiError(err));
    },
  });

  const handleStart = (orderId: string) => {
    if (!online) {
      enqueue({ type: 'start', orderId, createdAt: new Date().toISOString() });
      return;
    }
    startMutation.mutate(orderId);
  };

  const handleConfirmFail = () => {
    if (!failTarget) return;
    if (!failReason.trim()) {
      setFailError(t('delivery.failReasonRequired'));
      return;
    }
    if (!online) {
      enqueue({
        type: 'fail',
        orderId: failTarget.order_id,
        reason: failReason.trim(),
        createdAt: new Date().toISOString(),
      });
      setFailTarget(null);
      setFailReason('');
      return;
    }
    failMutation.mutate({ orderId: failTarget.order_id, reason: failReason.trim() });
  };

  const summary = summaryQuery.data ?? readSummaryCache(summaryStorageKey);

  return (
    <div className="space-y-4">
      {!online && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-card-compact border border-amber/40 bg-amber/15 p-3.5 text-xs text-charcoal"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber" strokeWidth={2} />
          <p>{t('delivery.offlineBanner')}</p>
        </div>
      )}

      {/* Availability toggle */}
      <div className="surface-card flex items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2.5">
          <span className={cn('h-3 w-3 rounded-full', isAvailable ? 'bg-green' : 'bg-amber')} />
          <span className="text-sm font-bold text-charcoal">
            {isAvailable ? t('delivery.available') : t('delivery.unavailable')}
          </span>
        </div>
        <button
          type="button"
          disabled={!online || availabilityMutation.isPending}
          onClick={() => availabilityMutation.mutate(!isAvailable)}
          className={cn(
            'min-h-[48px] rounded-btn px-4 text-xs font-bold transition disabled:opacity-50',
            isAvailable ? 'border border-olive/25 bg-white text-olive' : 'bg-olive text-cream',
          )}
        >
          {isAvailable ? t('delivery.unavailable') : t('delivery.available')}
        </button>
      </div>

      {/* Summary counters */}
      <div className="grid grid-cols-2 gap-3">
        <div className="surface-card p-3.5">
          <p className="text-xs text-charcoal/70">{t('delivery.summaryAssigned')}</p>
          <p className="mt-1 font-sora text-2xl font-bold text-charcoal tabular-figures">
            {summary?.assigned ?? deliveries.length}
          </p>
        </div>
        <div className="surface-card p-3.5">
          <p className="text-xs text-charcoal/70">{t('delivery.summaryCompleted')}</p>
          <p className="mt-1 font-sora text-2xl font-bold text-green tabular-figures">
            {summary?.completed_today ?? 0}
          </p>
        </div>
        <div className="surface-card p-3.5">
          <p className="text-xs text-charcoal/70">{t('delivery.summaryFailed')}</p>
          <p className="mt-1 font-sora text-2xl font-bold text-terracotta tabular-figures">
            {summary?.failed_today ?? 0}
          </p>
        </div>
        <div className="surface-card p-3.5">
          <p className="text-xs text-charcoal/70">{t('delivery.summaryCod')}</p>
          <p className="mt-1 font-sora text-lg font-bold text-olive tabular-figures">
            {formatDzd(summary?.cod_total_dzd ?? '0', lang)}
          </p>
        </div>
      </div>

      {/* Detail view or Assigned list */}
      {selectedOrder ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setSelectedOrderId(null)}
            className="min-h-[48px] text-sm font-semibold text-olive underline underline-offset-4"
          >
            ← {t('delivery.backToList')}
          </button>

          <article className="surface-card space-y-4 p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-sora text-lg font-bold text-charcoal">
                  <Ltr>{selectedOrder.order_number}</Ltr>
                </h2>
                <p className="text-xs text-charcoal/70">
                  {t('delivery.itemsCount', { count: selectedOrder.items_count })}
                </p>
              </div>
              <StatusPill status={selectedOrder.status} context="delivery" />
            </div>

            {pendingOrderIds.has(selectedOrder.order_id) && (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber/15 px-3 py-1 text-xs font-semibold text-charcoal">
                <AlertTriangle className="h-3.5 w-3.5 text-amber" strokeWidth={2} />
                {t('delivery.pendingSync')}
              </div>
            )}

            <div className="space-y-2 rounded-btn bg-cream/60 p-3.5 text-sm">
              <p className="font-bold text-charcoal">{selectedOrder.customer.full_name}</p>
              <p className="flex items-start gap-2 text-xs text-charcoal/80">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-olive" strokeWidth={1.75} />
                <span>{selectedOrder.delivery_address}</span>
              </p>
              <p className="flex items-center justify-between border-t border-olive/10 pt-2 text-sm font-bold text-olive">
                <span>{t('delivery.codLabel')}</span>
                <span className="font-sora text-lg tabular-figures">
                  {formatDzd(selectedOrder.cod_amount_dzd, lang)}
                </span>
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <a
                href={`tel:${selectedOrder.customer.phone}`}
                className="flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-btn border border-olive/20 bg-white text-xs font-semibold text-olive"
              >
                <Phone className="h-4 w-4" strokeWidth={1.75} />
                {t('delivery.callCustomer')}
              </a>
              <a
                href={`sms:${selectedOrder.customer.phone}`}
                className="flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-btn border border-olive/20 bg-white text-xs font-semibold text-olive"
              >
                <MessageSquare className="h-4 w-4" strokeWidth={1.75} />
                {t('delivery.smsCustomer')}
              </a>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedOrder.delivery_address)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-btn border border-olive/20 bg-white text-xs font-semibold text-olive"
              >
                <MapPin className="h-4 w-4" strokeWidth={1.75} />
                Maps
              </a>
            </div>

            <div className="space-y-2.5 pt-2">
              {selectedOrder.status === 'READY' && (
                <Button
                  variant="primary"
                  disabled={pendingOrderIds.has(selectedOrder.order_id)}
                  className="min-h-[56px] w-full text-base"
                  icon={<Play className="h-5 w-5" strokeWidth={2} />}
                  loading={startMutation.isPending}
                  onClick={() => handleStart(selectedOrder.order_id)}
                >
                  {t('delivery.startDelivery')}
                </Button>
              )}

              {selectedOrder.status === 'OUT_FOR_DELIVERY' && (
                <Button
                  variant="primary"
                  disabled={!online}
                  className="min-h-[56px] w-full text-base"
                  icon={<ShieldCheck className="h-5 w-5" strokeWidth={2} />}
                  onClick={() => {
                    setConfirmTarget(selectedOrder);
                    setCodeInput('');
                    setCashCollected(false);
                    setPhotoUrl('');
                    setConfirmError(null);
                  }}
                >
                  {t('delivery.confirmDelivery')}
                </Button>
              )}

              {selectedOrder.status === 'OUT_FOR_DELIVERY' && !online && (
                <p className="text-center text-xs text-amber">
                  {t('delivery.confirmNeedsNetwork')}
                </p>
              )}

              {selectedOrder.status === 'OUT_FOR_DELIVERY' && (
                <Button
                  variant="destructive"
                  disabled={pendingOrderIds.has(selectedOrder.order_id)}
                  className="min-h-[48px] w-full"
                  icon={<XCircle className="h-4 w-4" strokeWidth={1.75} />}
                  onClick={() => {
                    setFailTarget(selectedOrder);
                    setFailReason('');
                    setFailError(null);
                  }}
                >
                  {t('delivery.reportFailure')}
                </Button>
              )}
            </div>
          </article>
        </div>
      ) : (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-charcoal">{t('delivery.assignedTitle')}</h2>
          {assignedQuery.isLoading && online ? (
            <div className="space-y-3">
              <div className="surface-card h-24 zadna-skeleton" />
              <div className="surface-card h-24 zadna-skeleton" />
            </div>
          ) : deliveries.length === 0 ? (
            <EmptyState
              icon={<Truck className="h-6 w-6" strokeWidth={1.75} />}
              title={t('delivery.emptyAssigned')}
            />
          ) : (
            deliveries.map((d) => (
              <button
                key={d.order_id}
                type="button"
                onClick={() => setSelectedOrderId(d.order_id)}
                className="surface-card block w-full space-y-2 p-4 text-start transition hover:border-olive/35"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-sora text-sm font-bold text-charcoal">
                      <Ltr>{d.order_number}</Ltr>
                    </p>
                    <p className="text-xs font-semibold text-charcoal/85">{d.customer.full_name}</p>
                  </div>
                  <StatusPill status={d.status} context="delivery" />
                </div>
                <p className="line-clamp-1 text-xs text-charcoal/70">{d.delivery_address}</p>
                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="text-charcoal/65">
                    {t('delivery.itemsCount', { count: d.items_count })}
                  </span>
                  <span className="font-sora text-sm font-bold text-olive tabular-figures">
                    {formatDzd(d.cod_amount_dzd, lang)}
                  </span>
                </div>
                {pendingOrderIds.has(d.order_id) && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber/15 px-2.5 py-0.5 text-[11px] font-semibold text-charcoal">
                    <AlertTriangle className="h-3 w-3 text-amber" strokeWidth={2} />
                    {t('delivery.pendingSync')}
                  </span>
                )}
              </button>
            ))
          )}
        </section>
      )}

      {/* Confirm 6-char delivery code Modal */}
      <Modal
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        title={t('delivery.confirmDelivery')}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmTarget(null)}>
              {t('delivery.cancel')}
            </Button>
            <Button
              variant="primary"
              className="min-h-[48px]"
              disabled={
                !online || cooldownSec > 0 || codeInput.trim().length !== 6 || !cashCollected
              }
              loading={confirmMutation.isPending}
              icon={<CheckCircle2 className="h-4 w-4" strokeWidth={2} />}
              onClick={() =>
                confirmTarget &&
                confirmMutation.mutate({
                  orderId: confirmTarget.order_id,
                  code: codeInput.trim().toUpperCase(),
                  pod_photo_url: photoUrl.trim() || null,
                })
              }
            >
              {t('delivery.confirmDelivery')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold">{t('delivery.codeLabel')}</label>
            <input
              type="text"
              dir="ltr"
              maxLength={6}
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                if (confirmError && cooldownSec <= 0) setConfirmError(null);
              }}
              placeholder={t('delivery.codePlaceholder')}
              className={cn(
                'mt-1.5 block min-h-[56px] w-full rounded-btn border border-olive/30 bg-white px-4 text-center font-sora text-2xl font-bold tracking-[0.25em] text-charcoal',
                shake && 'zadna-shake border-terracotta',
              )}
            />
            {cooldownSec > 0 && (
              <p className="mt-1 text-xs font-semibold text-terracotta">
                {t('delivery.cooldownActive', { seconds: cooldownSec })}
              </p>
            )}
            {confirmError && cooldownSec <= 0 && (
              <p className="mt-1 text-xs font-semibold text-terracotta">{confirmError}</p>
            )}
          </div>

          <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-btn border border-olive/15 bg-cream/50 px-3.5 text-sm">
            <input
              type="checkbox"
              checked={cashCollected}
              onChange={(e) => setCashCollected(e.target.checked)}
              className="h-5 w-5 rounded border-olive/30 text-olive"
            />
            <span>{t('delivery.cashCollected')}</span>
          </label>

          <div>
            <label className="block text-xs font-semibold">{t('delivery.photoUrl')}</label>
            <input
              type="url"
              dir="ltr"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              className="mt-1 block min-h-[48px] w-full rounded-btn border border-olive/20 px-3 text-sm"
            />
          </div>
        </div>
      </Modal>

      {/* Fail Delivery Modal */}
      <Modal
        open={Boolean(failTarget)}
        onClose={() => setFailTarget(null)}
        dangerHeader
        size="sm"
        title={t('delivery.reportFailure')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setFailTarget(null)}>
              {t('delivery.cancel')}
            </Button>
            <Button
              variant="destructive"
              className="min-h-[48px]"
              loading={failMutation.isPending}
              onClick={handleConfirmFail}
            >
              {t('delivery.confirmFail')}
            </Button>
          </div>
        }
      >
        <div className="space-y-2">
          <label className="block text-xs font-semibold">{t('delivery.failReasonLabel')}</label>
          <textarea
            rows={3}
            value={failReason}
            onChange={(e) => {
              setFailReason(e.target.value);
              if (failError) setFailError(null);
            }}
            placeholder={t('delivery.failReasonPlaceholder')}
            className="block w-full rounded-btn border border-terracotta/30 px-3 py-2 text-sm"
          />
          {failError && <p className="text-xs text-terracotta">{failError}</p>}
        </div>
      </Modal>
    </div>
  );
}
